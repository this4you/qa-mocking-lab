const { Client } = require("pg");

describe("OrderRepository Integration", () => {
    let client: any;

    beforeAll(async () => {
        client = new Client({
            host: process.env.DB_HOST || "localhost",
            port: Number(process.env.DB_PORT) || 5433,
            user: process.env.DB_USER || "postgres",
            password: process.env.DB_PASSWORD || "postgres",
            database: process.env.DB_NAME || "test_db",
        });

        await client.connect();

        await client.query(`
            CREATE TABLE IF NOT EXISTS orders (
                                                  id SERIAL PRIMARY KEY,
                                                  email VARCHAR(255),
                total INTEGER,
                currency VARCHAR(10),==
                created_at TIMESTAMP DEFAULT NOW()
                )
        `);
    }, 15000);

    afterAll(async () => {
        await client.query("DROP TABLE IF EXISTS orders");
        await client.end();
    }, 15000);

    afterEach(async () => {
        await client.query("DELETE FROM orders");
    }, 15000);

    test("should insert and retrieve order", async () => {
        // Given
        const orderData = {
            email: "test@example.com",
            total: 5000,
            currency: "USD",
        };

        // When
        const insertResult = await client.query(
            "INSERT INTO orders (email, total, currency) VALUES ($1, $2, $3) RETURNING id",
            [orderData.email, orderData.total, orderData.currency]
        );
        const orderId = insertResult.rows[0].id;

        // Then
        const selectResult = await client.query(
            "SELECT * FROM orders WHERE id = $1",
            [orderId]
        );
        const order = selectResult.rows[0];
        expect(order.email).toBe(orderData.email);
        expect(order.total).toBe(orderData.total);
        expect(order.currency).toBe(orderData.currency);
    });

    test("should update order total", async () => {
        // Given
        const insertResult = await client.query(
            "INSERT INTO orders (email, total, currency) VALUES ($1, $2, $3) RETURNING id",
            ["test@example.com", 5000, "USD"]
        );
        const orderId = insertResult.rows[0].id;

        // When
        await client.query(
            "UPDATE orders SET total = $1 WHERE id = $2",
            [6000, orderId]
        );

        // Then
        const selectResult = await client.query(
            "SELECT total FROM orders WHERE id = $1",
            [orderId]
        );
        expect(selectResult.rows[0].total).toBe(6000);
    });
});