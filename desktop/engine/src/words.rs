//! What the program itself says, in three languages. The panel reads the same file.
use crate::model::Language;
use std::collections::HashMap;
use std::sync::LazyLock;

static WORDS: LazyLock<HashMap<String, [String; 3]>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../shared/words.json")).unwrap_or_default()
});
const LOCALES: [&str; 3] = ["en", "es", "ca"];

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Words(usize);

impl Words {
    /// The language that the person has set, or the first one in the list of Windows that
    /// OpenClick speaks.
    pub fn new(language: Language, preferred: impl IntoIterator<Item = String>) -> Words {
        let spoken = |name: &str| {
            let code = name.split(['-', '_']).next().unwrap_or_default();
            LOCALES
                .iter()
                .position(|locale| code.eq_ignore_ascii_case(locale))
        };
        Words(match language {
            Language::En => 0,
            Language::Es => 1,
            Language::Ca => 2,
            Language::Auto => preferred
                .into_iter()
                .find_map(|name| spoken(&name))
                .unwrap_or(0),
        })
    }

    pub fn locale(self) -> &'static str {
        LOCALES[self.0]
    }

    pub fn say(self, key: &'static str) -> &'static str {
        WORDS.get(key).map_or(key, |texts| &texts[self.0])
    }

    /// The names of the controls, by their type in UI Automation.
    pub fn kinds(self) -> HashMap<i32, String> {
        let names = WORDS.iter().filter_map(|(key, texts)| {
            let kind = key.strip_prefix("kind.")?.parse().ok()?;
            Some((kind, texts[self.0].clone()))
        });
        names.collect()
    }

    /// Shortcuts are saved as `Control+Shift+F8`.
    pub fn keys(self, keys: &str) -> String {
        let name = |key: &str| {
            let word = WORDS.get(&format!("key.{key}"));
            let plain = key.strip_prefix("Key").or(key.strip_prefix("Digit"));
            word.map_or(plain.unwrap_or(key), |texts| &texts[self.0])
                .to_owned()
        };
        keys.split('+').map(name).collect::<Vec<_>>().join(" + ")
    }

    pub fn clicks(self, count: u64) -> String {
        if count == 1 {
            return self.say("clicks.one").into();
        }
        let digits = count.to_string();
        let mut number = String::new();
        for (at, digit) in digits.char_indices() {
            if at > 0 && (digits.len() - at).is_multiple_of(3) {
                number.push(if self.0 == 0 { ',' } else { '.' });
            }
            number.push(digit);
        }
        self.say("clicks").replace("{count}", &number)
    }
}
