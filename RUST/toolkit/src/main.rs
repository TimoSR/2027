use toolkit::{calc, geometry, text};

fn main() {
    show_shapes();
    show_calc();
    show_text();
}

fn show_shapes() {
    println!("== Shapes (trait objects) ==");
    let shapes: Vec<geometry::Shape> = std::vec![
        Box::new(geometry::Circle::new(1.5)),
        Box::new(geometry::Rect::new(3.0, 4.0)),
    ];

    for shape in &shapes {
        println!("{:>6}: area = {:.2}", shape.name(), shape.area());
    }

    println!(" total: {:.2}", geometry::total_area(&shapes));
}

fn show_calc() {
    println!("\n== Calculator (Result & errors) ==");

    let expressions = [
        calc::Expression::new(3.0, calc::Operator::Add, 4.0),
        calc::Expression::new(10.0, calc::Operator::Divide, 4.0),
        calc::Expression::new(6.0, calc::Operator::Multiply, 7.0),
        calc::Expression::new(7.0, calc::Operator::Divide, 0.0),
    ];

    for expression in expressions {
        let written = expression.to_string();

        let outcome = match expression.evaluate() {
            Ok(value) => format!("= {value}"),
            Err(error) => format!("-> error: {error}"),
        };

        println!("{written:>8} {outcome}");
    }
}

fn show_text() {
    println!("\n== Word frequency (loops & HashMap) ==");
    let text = "the quick brown fox jumps over the lazy dog. The dog sleeps.";

    for (word, count) in text::top_words(text, 3) {
        println!("{word:>6}: {count}");
    }

    if let Some(word) = text::longest_word(text, &["sleeps"]) {
        println!("longest word (ignoring \"sleeps\"): {word}");
    }
}
