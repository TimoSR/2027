use super::Sku;

/// Why a warehouse operation was refused.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Error {
    /// The warehouse holds no item with this SKU.
    UnknownSku(Sku),
    /// The warehouse already holds an item with this SKU.
    DuplicateSku(Sku),
    /// More units were asked for than the warehouse holds.
    InsufficientStock {
        sku: Sku,
        requested: u32,
        available: u32,
    },
    /// The text is not a SKU in the form `SKU-1001`.
    MalformedSku(String),
}

impl std::fmt::Display for Error {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        return match self {
            Error::UnknownSku(sku) => write!(formatter, "no item with {sku}"),
            Error::DuplicateSku(sku) => write!(formatter, "{sku} is already in the warehouse"),
            Error::InsufficientStock {
                sku,
                requested,
                available,
            } => write!(
                formatter,
                "cannot ship {requested} of {sku}, only {available} in stock"
            ),
            Error::MalformedSku(text) => write!(formatter, "\"{text}\" is not a SKU"),
        };
    }
}

impl std::error::Error for Error {}
