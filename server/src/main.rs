use std::net::SocketAddr;
use std::sync::Arc;

use tokio::sync::{broadcast, Semaphore};

use selfstream_kit::pairing::{PairingServer, PairingServerOptions};

use obtura_server::api::{
    build_obtura_manifest, build_router, ObturaState, DEFAULT_RAW_DEVELOP_CONCURRENCY,
    OBTURA_VERSION,
};
use obtura_server::bridge::Bridge;
use obtura_server::config::Config;
use obtura_server::store::Store;

#[tokio::main]
async fn main() {
    let cfg = Config::load();
    let store = Arc::new(Store::new(&cfg.data_dir).expect("initialize Obtura capture store"));

    if cfg.demo_mode {
        match store.seed_demo_data() {
            Ok(added) if added > 0 => {
                eprintln!("obtura-server: DEMO_MODE=1 seeded {added} photographic demo captures");
            }
            Ok(_) => {}
            Err(e) => eprintln!("obtura-server: warning seeding demo data: {e}"),
        }
    }

    let devices_file = store.data_dir().join("devices.json");
    let pairing = Arc::new(
        PairingServer::new(PairingServerOptions {
            devices_file: Some(devices_file),
            ..Default::default()
        })
        .expect("initialize Pairing v2 server"),
    );

    let bridge = Arc::new(Bridge::new(Arc::clone(&store), &cfg).expect("initialize bridge"));
    let (events_tx, _) = broadcast::channel(128);
    let manifest = build_obtura_manifest();

    let state = Arc::new(ObturaState {
        web_dir: cfg.web_dir.clone(),
        config: cfg.clone(),
        store: Arc::clone(&store),
        bridge,
        pairing,
        events_tx,
        manifest,
        raw_develop_semaphore: Arc::new(Semaphore::new(DEFAULT_RAW_DEVELOP_CONCURRENCY)),
    });

    let app = build_router(state).merge(obtura_server::ota::router(cfg.data_dir.join("ota")));

    let addr: SocketAddr = cfg
        .bind
        .parse()
        .expect("OBTURA_BIND must be a valid host:port SocketAddr");
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("bind TCP listener");
    let local_addr = listener.local_addr().expect("local_addr");

    eprintln!(
        "Obtura Companion & Native Rust RAW Server v{OBTURA_VERSION} listening on http://{local_addr}"
    );
    eprintln!(
        "  Data dir: {} | Captures: {} | DEMO_MODE={} | Bridge={}",
        store.data_dir().display(),
        store.count(),
        cfg.demo_mode,
        cfg.gphotos_mode
    );

    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown_signal())
    .await
    .expect("serve axum");
}

async fn shutdown_signal() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };
    #[cfg(unix)]
    let terminate = async {
        if let Ok(mut sig) =
            tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        {
            sig.recv().await;
        }
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
}
