use super::words::split_words;

/// Count how often each word appears, ignoring case and punctuation.
///
/// The result is sorted by count (highest first), then alphabetically.
pub fn word_freq(text: &str) -> Vec<(String, usize)> {
    let mut counts = std::collections::HashMap::<String, usize>::new();

    for word in split_words(text) {
        let count = counts.entry(word.to_lowercase()).or_insert(0);
        *count += 1;
    }

    let mut freq = Vec::from_iter(counts);
    freq.sort_by(most_frequent_first);

    return freq;
}

/// The `limit` most frequent words in `text`.
pub fn top_words(text: &str, limit: usize) -> Vec<(String, usize)> {
    let mut freq = word_freq(text);
    freq.truncate(limit);

    return freq;
}

/// Ordering for `(word, count)` pairs: higher counts first, ties alphabetical.
fn most_frequent_first(first: &(String, usize), second: &(String, usize)) -> std::cmp::Ordering {
    let (first_word, first_count) = first;
    let (second_word, second_count) = second;

    if first_count != second_count {
        return second_count.cmp(first_count);
    }

    return first_word.cmp(second_word);
}
