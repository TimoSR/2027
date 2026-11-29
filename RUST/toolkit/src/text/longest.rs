use super::words::split_words;

/// The longest word in `text`, skipping any word listed in `stop_words`.
///
/// The result is a slice of `text`, which is what `'text` says: it stays valid
/// for as long as the text does, and does not depend on `stop_words` at all.
/// If several words share the longest length, the first one wins.
pub fn longest_word<'text>(text: &'text str, stop_words: &[&str]) -> Option<&'text str> {
    let mut longest: Option<&'text str> = None;
    let mut longest_length = 0;

    for word in split_words(text) {
        if is_stop_word(word, stop_words) {
            continue;
        }

        let length = word.chars().count();

        if length > longest_length {
            longest = Some(word);
            longest_length = length;
        }
    }

    return longest;
}

fn is_stop_word(word: &str, stop_words: &[&str]) -> bool {
    for stop_word in stop_words {
        if stop_word.eq_ignore_ascii_case(word) {
            return true;
        }
    }

    return false;
}
