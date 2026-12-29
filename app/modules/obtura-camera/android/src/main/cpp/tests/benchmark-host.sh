#!/usr/bin/env bash
set -euo pipefail

# Run with JDK 17, kotlinc and clang++: bash <this-file>
# Benchmarks the production Kotlin fallback and JNI entry on the host JVM using synthetic planes.
cpp_dir="$(cd "$(dirname "$0")/.." && pwd)"
analyzer="$cpp_dir/../java/expo/modules/obturacamera/FrameTelemetryAnalyzer.kt"
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT

if [[ "$(uname -s)" == Darwin ]]; then
  java_home="${JAVA_HOME:-$(/usr/libexec/java_home -v 17)}"
  library=libobtura_telemetry.dylib
  jni_platform=darwin
  linking=-dynamiclib
else
  java_home="${JAVA_HOME:?Set JAVA_HOME to JDK 17}"
  library=libobtura_telemetry.so
  jni_platform=linux
  linking=-shared
fi

clang++ -std=c++20 -O3 -Wall -Wextra -Werror -fPIC "$linking" \
  -I "$java_home/include" -I "$java_home/include/$jni_platform" \
  "$cpp_dir/frame_telemetry.cpp" "$cpp_dir/frame_telemetry_jni.cpp" -o "$scratch/$library"

# Numeric parity between the optimized NEON path and the forced scalar reference.
clang++ -std=c++20 -O3 -Wall -Wextra -Werror -I "$cpp_dir" \
  "$cpp_dir/frame_telemetry.cpp" "$cpp_dir/tests/KernelParity.cpp" \
  -o "$scratch/kernel_parity_optimized"
clang++ -std=c++20 -O3 -Wall -Wextra -Werror -DOBTURA_TELEMETRY_FORCE_SCALAR -I "$cpp_dir" \
  "$cpp_dir/frame_telemetry.cpp" "$cpp_dir/tests/KernelParity.cpp" \
  -o "$scratch/kernel_parity_scalar"
"$scratch/kernel_parity_optimized" >"$scratch/parity_optimized.txt"
"$scratch/kernel_parity_scalar" >"$scratch/parity_scalar.txt"
diff -u "$scratch/parity_scalar.txt" "$scratch/parity_optimized.txt"
echo "Paridade numérica exata entre otimizado e escalar em $(wc -l <"$scratch/parity_optimized.txt" | tr -d ' ') casos."

# Only the Android wrappers are stubbed. Both accumulation routines use the shipping code.
cat >"$scratch/Graphics.kt" <<'EOF'
package android.graphics
object ImageFormat { const val YUV_420_888 = 35 }
EOF
cat >"$scratch/View.kt" <<'EOF'
package android.view
class Surface
EOF
cat >"$scratch/Threads.kt" <<'EOF'
package android.os
class HandlerThread(name: String) : Thread(name) {
  val looper = Any()
  fun quitSafely() = true
}
class Handler(val looper: Any)
object SystemClock { fun elapsedRealtime() = System.nanoTime() / 1_000_000 }
EOF
cat >"$scratch/Media.kt" <<'EOF'
package android.media
import android.os.Handler
import android.view.Surface
import java.nio.ByteBuffer
class Image(val width: Int, val height: Int, val planes: Array<Plane>) {
  class Plane(val buffer: ByteBuffer, val rowStride: Int, val pixelStride: Int)
  fun close() {}
}
@Suppress("UNUSED_PARAMETER")
class ImageReader {
  companion object { fun newInstance(w: Int, h: Int, f: Int, max: Int) = ImageReader() }
  val surface = Surface()
  fun acquireLatestImage(): Image? = null
  fun setOnImageAvailableListener(listener: (ImageReader) -> Unit, handler: Handler) {}
  fun close() {}
}
EOF

"$java_home/bin/java" -version
JAVA_HOME="$java_home" kotlinc -jvm-target 17 -include-runtime \
  "$scratch/"*.kt "$analyzer" "$cpp_dir/tests/TelemetryBenchmark.kt" -d "$scratch/telemetry.jar"
"$java_home/bin/java" -Djava.library.path="$scratch" -jar "$scratch/telemetry.jar"
