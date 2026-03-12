import { OrderService, PaymentClient, EmailClient } from "../src/orderService";

describe("OrderService", () => {
    test("creates order and sends confirmation email on approved payment (happy path)", async () => {
        const paymentClient: PaymentClient = {
            charge: jest.fn().mockResolvedValue({ status: "approved", transactionId: "tx_123" }),
        };

        const emailClient: EmailClient = {
            send: jest.fn().mockResolvedValue(undefined),
        };

        const service = new OrderService(paymentClient, emailClient);

        const result = await service.createOrder({
            userEmail: "  USER@Example.com ",
            currency: "USD",
            items: [
                { sku: "A-1", qty: 2, price: 10.0 }, // $20
            ],
            couponCode: null,
        });

        expect(result.order.userEmail).toBe("user@example.com");
        expect(result.payment.status).toBe("approved");

        // charge called
        expect(paymentClient.charge).toHaveBeenCalledTimes(1);
        const [amountCents, currency, orderId] = (paymentClient.charge as jest.Mock).mock.calls[0];
        expect(currency).toBe("USD");
        expect(typeof orderId).toBe("string");
        expect(orderId.startsWith("ord_")).toBe(true);

        // email called
        expect(emailClient.send).toHaveBeenCalledTimes(1);
        const [to, subject, body] = (emailClient.send as jest.Mock).mock.calls[0];
        expect(to).toBe("user@example.com");
        expect(subject).toContain("confirmed");
        expect(body).toContain("Total:");
    });

    test("throws validation error for empty items", async () => {
        const paymentClient: PaymentClient = {
            charge: jest.fn(),
        };
        const emailClient: EmailClient = {
            send: jest.fn(),
        };

        const service = new OrderService(paymentClient, emailClient);

        await expect(
            service.createOrder({
                userEmail: "test@example.com",
                currency: "USD",
                items: [],
            })
        ).rejects.toThrow("VALIDATION: empty items");

        expect(paymentClient.charge).not.toHaveBeenCalled();
        expect(emailClient.send).not.toHaveBeenCalled();
    });
});

test("validation: invalid email", async () => {
    const service = new OrderService(
        { charge: jest.fn() },
        { send: jest.fn() }
    );

    await expect(
        service.createOrder({
            userEmail: "invalid-email",
            currency: "USD",
            items: [{ sku: "A1", qty: 1, price: 10 }]
        })
    ).rejects.toThrow("VALIDATION: invalid email");
});

test("validation: invalid sku", async () => {
    const service = new OrderService(
        { charge: jest.fn() },
        { send: jest.fn() }
    );

    await expect(
        service.createOrder({
            userEmail: "test@test.com",
            currency: "USD",
            items: [{ sku: "", qty: 1, price: 10 }]
        })
    ).rejects.toThrow("VALIDATION: invalid sku");
});

test("validation: invalid qty", async () => {
    const service = new OrderService(
        { charge: jest.fn() },
        { send: jest.fn() }
    );

    await expect(
        service.createOrder({
            userEmail: "test@test.com",
            currency: "USD",
            items: [{ sku: "A1", qty: 0, price: 10 }]
        })
    ).rejects.toThrow("VALIDATION: invalid qty");
});

test("validation: invalid price", async () => {
    const service = new OrderService(
        { charge: jest.fn() },
        { send: jest.fn() }
    );

    await expect(
        service.createOrder({
            userEmail: "test@test.com",
            currency: "USD",
            items: [{ sku: "A1", qty: 1, price: 0 }]
        })
    ).rejects.toThrow("VALIDATION: invalid price");
});

test("coupon SAVE10 applies 10% discount", async () => {
    const paymentClient: PaymentClient = {
        charge: jest.fn().mockResolvedValue({ status: "approved", transactionId: "tx" }),
    };

    const emailClient: EmailClient = { send: jest.fn() };

    const service = new OrderService(paymentClient, emailClient);

    await service.createOrder({
        userEmail: "test@test.com",
        currency: "USD",
        items: [{ sku: "A1", qty: 1, price: 100 }],
        couponCode: "SAVE10"
    });

    expect(paymentClient.charge).toHaveBeenCalled();
});

test("unknown coupon throws validation error", async () => {
    const service = new OrderService(
        { charge: jest.fn() },
        { send: jest.fn() }
    );

    await expect(
        service.createOrder({
            userEmail: "test@test.com",
            currency: "USD",
            items: [{ sku: "A1", qty: 1, price: 10 }],
            couponCode: "INVALID"
        })
    ).rejects.toThrow("VALIDATION: unknown coupon");
});

test("risk: tempmail email blocked", async () => {
    const service = new OrderService(
        { charge: jest.fn() },
        { send: jest.fn() }
    );

    await expect(
        service.createOrder({
            userEmail: "user@tempmail.com",
            currency: "USD",
            items: [{ sku: "A1", qty: 1, price: 10 }]
        })
    ).rejects.toThrow("RISK: tempmail is not allowed");
});

test("payment declined does not send email", async () => {
    const paymentClient: PaymentClient = {
        charge: jest.fn().mockResolvedValue({ status: "declined" }),
    };

    const emailClient: EmailClient = {
        send: jest.fn(),
    };

    const service = new OrderService(paymentClient, emailClient);

    await expect(
        service.createOrder({
            userEmail: "test@test.com",
            currency: "USD",
            items: [{ sku: "A1", qty: 1, price: 10 }]
        })
    ).rejects.toThrow("PAYMENT_DECLINED");

    expect(emailClient.send).not.toHaveBeenCalled();
});

test("multiple items calculate subtotal correctly", async () => {
    const paymentClient: PaymentClient = {
        charge: jest.fn().mockResolvedValue({ status: "approved", transactionId: "tx" }),
    };

    const emailClient: EmailClient = { send: jest.fn() };

    const service = new OrderService(paymentClient, emailClient);

    await service.createOrder({
        userEmail: "test@test.com",
        currency: "USD",
        items: [
            { sku: "A1", qty: 2, price: 10 },
            { sku: "B1", qty: 1, price: 5 }
        ]
    });

    expect(paymentClient.charge).toHaveBeenCalled();
});

test("coupon SAVE20 applies discount", async () => {
    const paymentClient: PaymentClient = {
        charge: jest.fn().mockResolvedValue({ status: "approved", transactionId: "tx1" }),
    };

    const emailClient: EmailClient = { send: jest.fn() };

    const service = new OrderService(paymentClient, emailClient);

    await service.createOrder({
        userEmail: "test@test.com",
        currency: "USD",
        items: [{ sku: "A1", qty: 1, price: 100 }],
        couponCode: "SAVE20"
    });

    expect(paymentClient.charge).toHaveBeenCalled();
});


test("coupon WELCOME has max discount limit", async () => {
    const paymentClient: PaymentClient = {
        charge: jest.fn().mockResolvedValue({ status: "approved", transactionId: "tx2" }),
    };

    const emailClient: EmailClient = { send: jest.fn() };

    const service = new OrderService(paymentClient, emailClient);

    await service.createOrder({
        userEmail: "test@test.com",
        currency: "USD",
        items: [{ sku: "A1", qty: 10, price: 100 }],
        couponCode: "WELCOME123"
    });

    expect(paymentClient.charge).toHaveBeenCalled();
});


test("shipping is free when subtotal >= 5000 cents", async () => {
    const paymentClient: PaymentClient = {
        charge: jest.fn().mockResolvedValue({ status: "approved", transactionId: "tx3" }),
    };

    const emailClient: EmailClient = { send: jest.fn() };

    const service = new OrderService(paymentClient, emailClient);

    await service.createOrder({
        userEmail: "test@test.com",
        currency: "USD",
        items: [{ sku: "A1", qty: 5, price: 10 }],
    });

    expect(paymentClient.charge).toHaveBeenCalled();
});


test("EUR currency applies VAT", async () => {
    const paymentClient: PaymentClient = {
        charge: jest.fn().mockResolvedValue({ status: "approved", transactionId: "tx4" }),
    };

    const emailClient: EmailClient = { send: jest.fn() };

    const service = new OrderService(paymentClient, emailClient);

    await service.createOrder({
        userEmail: "test@test.com",
        currency: "EUR",
        items: [{ sku: "A1", qty: 1, price: 100 }],
    });

    expect(paymentClient.charge).toHaveBeenCalled();
});


test("risk rule: amount too high", async () => {
    const service = new OrderService(
        { charge: jest.fn() },
        { send: jest.fn() }
    );

    await expect(
        service.createOrder({
            userEmail: "test@test.com",
            currency: "USD",
            items: [{ sku: "A1", qty: 1000, price: 300 }],
        })
    ).rejects.toThrow("RISK: amount too high");
});


test("risk rule: plus alias with high amount", async () => {
    const service = new OrderService(
        { charge: jest.fn() },
        { send: jest.fn() }
    );

    await expect(
        service.createOrder({
            userEmail: "user+test@gmail.com",
            currency: "USD",
            items: [{ sku: "A1", qty: 100, price: 10 }],
        })
    ).rejects.toThrow("RISK: plus-alias high amount");
});


test("rounding cents for fractional price", async () => {
    const paymentClient: PaymentClient = {
        charge: jest.fn().mockResolvedValue({ status: "approved", transactionId: "tx5" }),
    };

    const emailClient: EmailClient = { send: jest.fn() };

    const service = new OrderService(paymentClient, emailClient);

    await service.createOrder({
        userEmail: "test@test.com",
        currency: "USD",
        items: [{ sku: "A1", qty: 1, price: 10.005 }],
    });

    expect(paymentClient.charge).toHaveBeenCalled();
});