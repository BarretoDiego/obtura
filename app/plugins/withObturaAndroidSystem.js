function loadConfigPlugins() {
  return require('@expo/config-plugins');
}

const CAMERA_INTENT_ACTIONS = [
  'android.media.action.STILL_IMAGE_CAMERA',
  'android.media.action.STILL_IMAGE_CAMERA_SECURE',
  'android.media.action.IMAGE_CAPTURE',
  'android.media.action.IMAGE_CAPTURE_SECURE',
  'android.media.action.VIDEO_CAMERA',
];

const OBTURA_SCHEME = 'obtura';
const SHORTCUTS_META_NAME = 'android.app.shortcuts';
const SHORTCUTS_META_RESOURCE = '@xml/obtura_shortcuts';
const HARDWARE_KEY_MARKER = 'ObturaSystemModule.dispatchHardwareKeyEvent';
const NEW_INTENT_MARKER = 'ObturaSystemModule.notifyNewIntent';

function findMainActivity(androidManifest) {
  const app = androidManifest?.manifest?.application?.[0];
  if (!app || !Array.isArray(app.activity)) {
    return null;
  }

  // Prefer the activity with MAIN + LAUNCHER, fallback to .MainActivity
  const launcherActivity = app.activity.find((activity) => {
    const filters = activity['intent-filter'] || [];
    return filters.some((filter) => {
      const hasMain = (filter.action || []).some(
        (a) => a?.$?.['android:name'] === 'android.intent.action.MAIN',
      );
      const hasLauncher = (filter.category || []).some(
        (c) => c?.$?.['android:name'] === 'android.intent.category.LAUNCHER',
      );
      return hasMain && hasLauncher;
    });
  });

  if (launcherActivity) return launcherActivity;

  return (
    app.activity.find(
      (activity) =>
        activity?.$?.['android:name'] === '.MainActivity' ||
        String(activity?.$?.['android:name'] || '').endsWith('.MainActivity'),
    ) || app.activity[0] || null
  );
}

function hasActionIntentFilter(intentFilters, actionName) {
  return intentFilters.some((filter) =>
    (filter.action || []).some((a) => a?.$?.['android:name'] === actionName),
  );
}

function hasSchemeDeepLinkFilter(intentFilters, scheme) {
  return intentFilters.some((filter) => {
    const hasView = (filter.action || []).some(
      (a) => a?.$?.['android:name'] === 'android.intent.action.VIEW',
    );
    const hasScheme = (filter.data || []).some((d) => d?.$?.['android:scheme'] === scheme);
    return hasView && hasScheme;
  });
}

/**
 * Pure AndroidManifest JSON modifier (exported for automated testing and Expo prebuild).
 */
function applyObturaManifestModifications(androidManifest) {
  const mainActivity = findMainActivity(androidManifest);
  if (!mainActivity) {
    return androidManifest;
  }

  mainActivity.$ = mainActivity.$ || {};
  delete mainActivity.$['android:showWhenLocked'];
  delete mainActivity.$['android:turnScreenOn'];
  if (!mainActivity.$['android:launchMode']) {
    mainActivity.$['android:launchMode'] = 'singleTask';
  }

  mainActivity['intent-filter'] = mainActivity['intent-filter'] || [];
  const filters = mainActivity['intent-filter'];

  for (const actionName of CAMERA_INTENT_ACTIONS) {
    if (!hasActionIntentFilter(filters, actionName)) {
      filters.push({
        action: [{ $: { 'android:name': actionName } }],
        category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
      });
    }
  }

  if (!hasSchemeDeepLinkFilter(filters, OBTURA_SCHEME)) {
    filters.push({
      action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
      category: [
        { $: { 'android:name': 'android.intent.category.DEFAULT' } },
        { $: { 'android:name': 'android.intent.category.BROWSABLE' } },
      ],
      data: [{ $: { 'android:scheme': OBTURA_SCHEME } }],
    });
  }

  mainActivity['meta-data'] = mainActivity['meta-data'] || [];
  const existingShortcutMeta = mainActivity['meta-data'].find(
    (meta) => meta?.$?.['android:name'] === SHORTCUTS_META_NAME,
  );
  if (existingShortcutMeta) {
    existingShortcutMeta.$['android:resource'] = SHORTCUTS_META_RESOURCE;
  } else {
    mainActivity['meta-data'].push({
      $: {
        'android:name': SHORTCUTS_META_NAME,
        'android:resource': SHORTCUTS_META_RESOURCE,
      },
    });
  }

  return androidManifest;
}

function addImportIfMissing(contents, importLine, isKotlin) {
  if (contents.includes(importLine)) return contents;
  const pkgMatch = contents.match(/^package\s+[^\n]+$/m);
  if (!pkgMatch) {
    return `${importLine}\n${contents}`;
  }
  const insertAt = pkgMatch.index + pkgMatch[0].length;
  return `${contents.slice(0, insertAt)}\n${importLine}${contents.slice(insertAt)}`;
}

function insertBeforeLastClassBrace(contents, snippet) {
  const lastBraceIndex = contents.lastIndexOf('}');
  if (lastBraceIndex === -1) return contents;
  return `${contents.slice(0, lastBraceIndex)}\n${snippet}\n${contents.slice(lastBraceIndex)}`;
}

/**
 * Pure MainActivity source modifier supporting both Kotlin (.kt) and Java (.java) templates.
 */
function applyObturaMainActivityModifications(contents, language = 'kt') {
  const isKotlin = language === 'kt' || contents.includes('class MainActivity :');
  let next = contents;

  if (isKotlin) {
    next = addImportIfMissing(next, 'import android.content.Intent', true);
    next = addImportIfMissing(next, 'import android.view.KeyEvent', true);
    next = addImportIfMissing(next, 'import expo.modules.obturasystem.ObturaSystemModule', true);
    next = addImportIfMissing(next, 'import expo.modules.obturasystem.ObturaScreenOrientation', true);
    if (!next.includes('ObturaScreenOrientation.restore(this)')) {
      next = next.replace(/super\.onCreate\([^\n]*\)/, '$&\n    ObturaScreenOrientation.restore(this)');
    }

    if (!next.includes(HARDWARE_KEY_MARKER)) {
      const existingOnKeyDown = /override\s+fun\s+onKeyDown\s*\([^)]*\)\s*:\s*Boolean\s*\{/;
      if (existingOnKeyDown.test(next)) {
        next = next.replace(
          existingOnKeyDown,
          (match) =>
            `${match}\n    if (ObturaSystemModule.dispatchHardwareKeyEvent(keyCode, event?.repeatCount ?: 0)) {\n      return true\n    }`,
        );
      } else {
        const keyDownMethod = [
          '  override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {',
          '    if (ObturaSystemModule.dispatchHardwareKeyEvent(keyCode, event?.repeatCount ?: 0)) {',
          '      return true',
          '    }',
          '    return super.onKeyDown(keyCode, event)',
          '  }',
        ].join('\n');
        next = insertBeforeLastClassBrace(next, keyDownMethod);
      }
    }

    if (!next.includes(NEW_INTENT_MARKER)) {
      const existingOnNewIntent = /override\s+fun\s+onNewIntent\s*\(\s*intent\s*:\s*Intent\??\s*\)\s*\{/;
      if (existingOnNewIntent.test(next)) {
        next = next.replace(
          existingOnNewIntent,
          (match) => `${match}\n    setIntent(intent)\n    ObturaSystemModule.notifyNewIntent(intent)`,
        );
      } else {
        const newIntentMethod = [
          '  override fun onNewIntent(intent: Intent) {',
          '    super.onNewIntent(intent)',
          '    setIntent(intent)',
          '    ObturaSystemModule.notifyNewIntent(intent)',
          '  }',
        ].join('\n');
        next = insertBeforeLastClassBrace(next, newIntentMethod);
      }
    }
    if (!next.includes('private fun applyObturaLockScreen')) {
      next = next.replace(/super\.onCreate\([^\n]*\)/, '$&\n    applyObturaLockScreen(intent)');
      next = next.replace(NEW_INTENT_MARKER + '(intent)', 'applyObturaLockScreen(intent)\n    ' + NEW_INTENT_MARKER + '(intent)');
      next = insertBeforeLastClassBrace(next, [
        '  private fun applyObturaLockScreen(intent: Intent?) {',
        '    val action = intent?.action',
        '    val secureCamera = action == "android.media.action.STILL_IMAGE_CAMERA_SECURE" ||',
        '      action == "android.media.action.IMAGE_CAPTURE_SECURE"',
        '    setShowWhenLocked(secureCamera)',
        '    setTurnScreenOn(secureCamera)',
        '  }',
      ].join('\n'));
    }
  } else {
    next = addImportIfMissing(next, 'import android.content.Intent;', false);
    next = addImportIfMissing(next, 'import android.view.KeyEvent;', false);
    next = addImportIfMissing(next, 'import expo.modules.obturasystem.ObturaSystemModule;', false);

    if (!next.includes(HARDWARE_KEY_MARKER)) {
      const existingOnKeyDown = /public\s+boolean\s+onKeyDown\s*\([^)]*\)\s*\{/;
      if (existingOnKeyDown.test(next)) {
        next = next.replace(
          existingOnKeyDown,
          (match) =>
            `${match}\n    int repeat = event != null ? event.getRepeatCount() : 0;\n    if (ObturaSystemModule.dispatchHardwareKeyEvent(keyCode, repeat)) {\n      return true;\n    }`,
        );
      } else {
        const keyDownMethod = [
          '  @Override',
          '  public boolean onKeyDown(int keyCode, KeyEvent event) {',
          '    int repeat = event != null ? event.getRepeatCount() : 0;',
          '    if (ObturaSystemModule.dispatchHardwareKeyEvent(keyCode, repeat)) {',
          '      return true;',
          '    }',
          '    return super.onKeyDown(keyCode, event);',
          '  }',
        ].join('\n');
        next = insertBeforeLastClassBrace(next, keyDownMethod);
      }
    }

    if (!next.includes(NEW_INTENT_MARKER)) {
      const existingOnNewIntent = /public\s+void\s+onNewIntent\s*\(\s*Intent\s+intent\s*\)\s*\{/;
      if (existingOnNewIntent.test(next)) {
        next = next.replace(
          existingOnNewIntent,
          (match) => `${match}\n    setIntent(intent);\n    ObturaSystemModule.notifyNewIntent(intent);`,
        );
      } else {
        const newIntentMethod = [
          '  @Override',
          '  public void onNewIntent(Intent intent) {',
          '    super.onNewIntent(intent);',
          '    setIntent(intent);',
          '    ObturaSystemModule.notifyNewIntent(intent);',
          '  }',
        ].join('\n');
        next = insertBeforeLastClassBrace(next, newIntentMethod);
      }
    }
  }

  return next;
}

/**
 * Expo Config Plugin configuring Obtura as an Android system/lock-screen camera,
 * wiring static App Shortcuts, deep links (`obtura://`), and hardware shutter keys.
 */
function withObturaAndroidSystem(config) {
  const { withAndroidManifest, withGradleProperties, withMainActivity } = loadConfigPlugins();

  config = withGradleProperties(config, (modConfig) => {
    const key = 'android.minSdkVersion';
    const properties = modConfig.modResults;
    const existing = properties.find((item) => item.type === 'property' && item.key === key);
    if (existing) {
      existing.value = String(Math.max(30, Number(existing.value) || 0));
    } else {
      properties.push({ type: 'property', key, value: '30' });
    }
    return modConfig;
  });

  config = withAndroidManifest(config, (modConfig) => {
    modConfig.modResults = applyObturaManifestModifications(modConfig.modResults);
    return modConfig;
  });

  config = withMainActivity(config, (modConfig) => {
    modConfig.modResults.contents = applyObturaMainActivityModifications(
      modConfig.modResults.contents,
      modConfig.modResults.language,
    );
    return modConfig;
  });

  return config;
}

module.exports = withObturaAndroidSystem;
module.exports.withObturaAndroidSystem = withObturaAndroidSystem;
module.exports.applyObturaManifestModifications = applyObturaManifestModifications;
module.exports.applyObturaMainActivityModifications = applyObturaMainActivityModifications;
module.exports.CAMERA_INTENT_ACTIONS = CAMERA_INTENT_ACTIONS;
