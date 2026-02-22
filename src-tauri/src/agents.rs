use serde::Deserialize;
use serde_json::Value;
use std::sync::LazyLock;

static API_KEY: LazyLock<Option<String>> = LazyLock::new(|| {
    // Try environment variable first
    if let Ok(key) = std::env::var("ANTHROPIC_API_KEY") {
        if !key.is_empty() {
            return Some(key);
        }
    }

    // Try loading from .env.local in the project directory (dev) or next to the binary
    for path in &[".env.local", "../.env.local", "../../.env.local"] {
        if let Ok(content) = std::fs::read_to_string(path) {
            for line in content.lines() {
                let line = line.trim();
                if let Some(val) = line.strip_prefix("ANTHROPIC_API_KEY=") {
                    let val = val.trim().trim_matches('"').trim_matches('\'');
                    if !val.is_empty() {
                        return Some(val.to_string());
                    }
                }
            }
        }
    }

    None
});

fn get_api_key() -> Result<&'static str, String> {
    API_KEY
        .as_deref()
        .ok_or_else(|| "ANTHROPIC_API_KEY not found. Set it in .env.local or as an environment variable.".to_string())
}

#[derive(Deserialize)]
pub struct AgentRequest {
    pub model: String,
    pub system: String,
    pub user_message: String,
    pub max_tokens: u32,
    #[serde(default)]
    pub tools: Vec<Value>,
}

#[derive(Deserialize)]
struct ContentBlock {
    #[serde(rename = "type")]
    block_type: String,
    text: Option<String>,
}

#[derive(Deserialize)]
struct ApiResponse {
    content: Vec<ContentBlock>,
}

/// Generic Anthropic API call. Keeps the API key in the Rust binary.
/// The frontend sends agent params, this makes the HTTP call and returns the text.
#[tauri::command]
pub async fn call_anthropic(request: AgentRequest) -> Result<String, String> {
    let api_key = get_api_key()?;

    let client = reqwest::Client::new();

    let mut body = serde_json::json!({
        "model": request.model,
        "max_tokens": request.max_tokens,
        "system": request.system,
        "messages": [{
            "role": "user",
            "content": request.user_message,
        }],
    });

    if !request.tools.is_empty() {
        body["tools"] = Value::Array(request.tools);
    }

    let response = client
        .post("https://api.anthropic.com/v1/messages")
        .header("x-api-key", api_key)
        .header("anthropic-version", "2023-06-01")
        .header("content-type", "application/json")
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("API request failed: {}", e))?;

    if !response.status().is_success() {
        let status = response.status();
        let text = response.text().await.unwrap_or_default();
        return Err(format!("Anthropic API error ({}): {}", status, text));
    }

    let api_response: ApiResponse = response
        .json()
        .await
        .map_err(|e| format!("Failed to parse API response: {}", e))?;

    // Extract text blocks
    let text = api_response
        .content
        .iter()
        .filter(|b| b.block_type == "text")
        .filter_map(|b| b.text.as_deref())
        .collect::<Vec<_>>()
        .join("");

    Ok(text)
}
