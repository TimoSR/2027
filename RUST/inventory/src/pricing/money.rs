/// An amount of money held as whole cents, so sums never pick up rounding
/// errors.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct Money {
    cents: u64,
}

impl Money {
    /// `Money::new(2, 50)` is two units and fifty cents.
    pub fn new(units: u64, cents: u64) -> Self {
        return Self {
            cents: units * 100 + cents,
        };
    }

    pub fn from_cents(cents: u64) -> Self {
        return Self { cents };
    }

    pub fn zero() -> Self {
        return Self { cents: 0 };
    }

    pub fn cents(&self) -> u64 {
        return self.cents;
    }

    /// `percent` hundredths of this amount, rounded down to a whole cent.
    pub fn percent(&self, percent: u8) -> Self {
        return Self {
            cents: self.cents * u64::from(percent) / 100,
        };
    }
}

impl std::ops::Add for Money {
    type Output = Self;

    fn add(self, other: Self) -> Self {
        return Self {
            cents: self.cents + other.cents,
        };
    }
}

impl std::ops::Sub for Money {
    type Output = Self;

    /// Money never goes negative: taking away more than there is leaves zero.
    fn sub(self, other: Self) -> Self {
        return Self {
            cents: self.cents.saturating_sub(other.cents),
        };
    }
}

impl std::ops::Mul<u32> for Money {
    type Output = Self;

    fn mul(self, quantity: u32) -> Self {
        return Self {
            cents: self.cents * u64::from(quantity),
        };
    }
}

impl std::fmt::Display for Money {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let written = format!("${}.{:02}", self.cents / 100, self.cents % 100);

        return formatter.pad(&written);
    }
}
