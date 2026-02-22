fn main() {
    // Read .env.local and embed ANTHROPIC_API_KEY as a compile-time constant.
    // Baked into the binary so it works in the production .app without a server.
    let manifest_dir = std::env::var("CARGO_MANIFEST_DIR").unwrap();
    let env_path = format!("{}/../.env.local", manifest_dir);

    if let Ok(content) = std::fs::read_to_string(&env_path) {
        for line in content.lines() {
            let line = line.trim();
            if let Some(val) = line.strip_prefix("ANTHROPIC_API_KEY=") {
                let val = val.trim().trim_matches('"').trim_matches('\'');
                if !val.is_empty() {
                    println!("cargo:rustc-env=ANTHROPIC_API_KEY_BAKED={}", val);
                }
            }
        }
    }

    // Re-run if .env.local changes
    println!("cargo:rerun-if-changed=../.env.local");

    tauri_build::build()
}
