/// Split `text` into its words. A word is an unbroken run of letters and digits.
pub(super) fn split_words(text: &str) -> Vec<&str> {
    let mut words = Vec::new();
    let mut word_start: Option<usize> = None;

    for (position, character) in text.char_indices() {
        if character.is_alphanumeric() {
            if word_start.is_none() {
                word_start = Some(position);
            }
        } else if let Some(start) = word_start {
            words.push(&text[start..position]);
            word_start = None;
        }
    }

    if let Some(start) = word_start {
        words.push(&text[start..]);
    }

    return words;
}
