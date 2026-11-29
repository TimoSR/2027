use super::Error;

const PREFIX: &str = "SKU-";

/// A stock keeping unit: the number that identifies one kind of item.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Sku {
    number: u32,
}

impl Sku {
    pub fn new(number: u32) -> Self {
        return Self { number };
    }

    pub fn number(&self) -> u32 {
        return self.number;
    }
}

impl std::fmt::Display for Sku {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let written = format!("{PREFIX}{}", self.number);

        return formatter.pad(&written);
    }
}

/// Reads the form [`Sku`] is displayed in, such as `SKU-1001`. This is for
/// text arriving from outside; code builds a SKU with [`Sku::new`].
impl std::str::FromStr for Sku {
    type Err = Error;

    fn from_str(text: &str) -> Result<Self, Error> {
        let digits = match text.strip_prefix(PREFIX) {
            Some(digits) => digits,
            None => return Err(Error::MalformedSku(text.to_string())),
        };

        if !is_all_digits(digits) {
            return Err(Error::MalformedSku(text.to_string()));
        }

        return match digits.parse::<u32>() {
            Ok(number) => Ok(Self::new(number)),
            Err(_) => Err(Error::MalformedSku(text.to_string())),
        };
    }
}

fn is_all_digits(text: &str) -> bool {
    if text.is_empty() {
        return false;
    }

    for character in text.chars() {
        if !character.is_ascii_digit() {
            return false;
        }
    }

    return true;
}
