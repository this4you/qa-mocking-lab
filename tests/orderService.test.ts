import { OrderService, PaymentClient, EmailClient } from "../src/orderService";

describe("OrderService", () => {
    let service: OrderService;
    let mockPaymentClient: PaymentClient;
    let mockEmailClient: EmailClient;

    beforeEach(() => {
        jest.clearAllMocks();

        mockPaymentClient = {
            charge: jest.fn(),
        };

        mockEmailClient = {
            send: jest.fn(),
        };

        service = new OrderService(mockPaymentClient, mockEmailClient);
    });


    // Happy path (starter test)


    test("creates order and sends confirmation email on approved payment (happy path)", async () => {
        // Given
        (mockPaymentClient.charge as jest.Mock).mockResolvedValue({
            status: "approved",
            transactionId: "tx_123",
        });
        (mockEmailClient.send as jest.Mock).mockResolvedValue(undefined);

        // When
        const result = await service.createOrder({
            userEmail: "  USER@Example.com ",
            currency: "USD",
            items: [
                { sku: "A-1", qty: 2, price: 10.0 },
            ],
            couponCode: null,
        });

        // Then
        expect(result.order.userEmail).toBe("user@example.com");
        expect(result.payment.status).toBe("approved");

        expect(mockPaymentClient.charge).toHaveBeenCalledTimes(1);
        const [amountCents, currency, orderId] = (mockPaymentClient.charge as jest.Mock).mock.calls[0];
        expect(currency).toBe("USD");
        expect(typeof orderId).toBe("string");
        expect(orderId.startsWith("ord_")).toBe(true);

        expect(mockEmailClient.send).toHaveBeenCalledTimes(1);
        const [to, subject, body] = (mockEmailClient.send as jest.Mock).mock.calls[0];
        expect(to).toBe("user@example.com");
        expect(subject).toContain("confirmed");
        expect(body).toContain("Total:");
    });


    // 8.1 Validation


    describe("Validation - Empty items", () => {
        test("should throw VALIDATION error for empty items array", async () => {
            // Given / When / Then
            await expect(
                service.createOrder({
                    userEmail: "test@example.com",
                    currency: "USD",
                    items: [],
                })
            ).rejects.toThrow("VALIDATION: empty items");

            expect(mockPaymentClient.charge).not.toHaveBeenCalled();
            expect(mockEmailClient.send).not.toHaveBeenCalled();
        });
    });

    describe("Validation - Email", () => {
        test("should throw VALIDATION error for email without @", async () => {
            // Given
            const orderData = {
                userEmail: "invalid-email",
                currency: "USD" as const,
                items: [{ sku: "A-1", qty: 1, price: 10.0 }],
            };

            // When / Then
            await expect(service.createOrder(orderData))
                .rejects
                .toThrow("VALIDATION: invalid email");

            expect(mockPaymentClient.charge).not.toHaveBeenCalled();
            expect(mockEmailClient.send).not.toHaveBeenCalled();
        });

        test("should throw VALIDATION error for empty email", async () => {
            // Given
            const orderData = {
                userEmail: "",
                currency: "USD" as const,
                items: [{ sku: "A-1", qty: 1, price: 10.0 }],
            };

            // When / Then
            await expect(service.createOrder(orderData))
                .rejects
                .toThrow("VALIDATION: invalid email");
        });
    });

    describe("Validation - SKU", () => {
        test("should throw VALIDATION error for empty sku", async () => {
            // Given
            const orderData = {
                userEmail: "test@example.com",
                currency: "USD" as const,
                items: [{ sku: "", qty: 1, price: 10.0 }],
            };

            // When / Then
            await expect(service.createOrder(orderData))
                .rejects
                .toThrow("VALIDATION: invalid sku");

            expect(mockPaymentClient.charge).not.toHaveBeenCalled();
            expect(mockEmailClient.send).not.toHaveBeenCalled();
        });
    });

    describe("Validation - Quantity", () => {
        test("should throw VALIDATION error for qty = 0", async () => {
            // Given
            const orderData = {
                userEmail: "test@example.com",
                currency: "USD" as const,
                items: [{ sku: "A-1", qty: 0, price: 10.0 }],
            };

            // When / Then
            await expect(service.createOrder(orderData))
                .rejects
                .toThrow("VALIDATION: invalid qty");
        });

        test("should throw VALIDATION error for negative qty", async () => {
            // Given
            const orderData = {
                userEmail: "test@example.com",
                currency: "USD" as const,
                items: [{ sku: "A-1", qty: -5, price: 10.0 }],
            };

            // When / Then
            await expect(service.createOrder(orderData))
                .rejects
                .toThrow("VALIDATION: invalid qty");
        });

        test("should throw VALIDATION error for non-integer qty (e.g. 1.5)", async () => {
            // Given
            const orderData = {
                userEmail: "test@example.com",
                currency: "USD" as const,
                items: [{ sku: "A-1", qty: 1.5, price: 10.0 }],
            };

            // When / Then
            await expect(service.createOrder(orderData))
                .rejects
                .toThrow("VALIDATION: invalid qty");
        });
    });

    describe("Validation - Price", () => {
        test("should throw VALIDATION error for price = 0", async () => {
            // Given
            const orderData = {
                userEmail: "test@example.com",
                currency: "USD" as const,
                items: [{ sku: "A-1", qty: 1, price: 0 }],
            };

            // When / Then
            await expect(service.createOrder(orderData))
                .rejects
                .toThrow("VALIDATION: invalid price");
        });

        test("should throw VALIDATION error for negative price", async () => {
            // Given
            const orderData = {
                userEmail: "test@example.com",
                currency: "USD" as const,
                items: [{ sku: "A-1", qty: 1, price: -100 }],
            };

            // When / Then
            await expect(service.createOrder(orderData))
                .rejects
                .toThrow("VALIDATION: invalid price");
        });

        test("should throw VALIDATION error for NaN price", async () => {
            // Given
            const orderData = {
                userEmail: "test@example.com",
                currency: "USD" as const,
                items: [{ sku: "A-1", qty: 1, price: NaN }],
            };

            // When / Then
            await expect(service.createOrder(orderData))
                .rejects
                .toThrow("VALIDATION: invalid price");
        });

        test("should throw VALIDATION error for Infinity price", async () => {
            // Given
            const orderData = {
                userEmail: "test@example.com",
                currency: "USD" as const,
                items: [{ sku: "A-1", qty: 1, price: Infinity }],
            };

            // When / Then
            await expect(service.createOrder(orderData))
                .rejects
                .toThrow("VALIDATION: invalid price");
        });
    });


    // 8.2 Coupons / Discount


    describe("Coupons / Discount", () => {
        beforeEach(() => {
            (mockPaymentClient.charge as jest.Mock).mockResolvedValue({
                status: "approved",
                transactionId: "tx_coupon",
            });
            (mockEmailClient.send as jest.Mock).mockResolvedValue(undefined);
        });

        test("SAVE10 should apply 10% discount", async () => {
            // Given: subtotal = $100 = 10000 cents
            const result = await service.createOrder({
                userEmail: "test@example.com",
                currency: "USD",
                items: [{ sku: "A-1", qty: 1, price: 100.0 }],
                couponCode: "SAVE10",
            });

            // Then: discount = floor(10000 * 0.1) = 1000
            // subtotal(10000) - discount(1000) = 9000 taxable
            // shipping = 0 (subtotal >= 5000)
            // tax = round(9000 * 0.0825) = 743
            // total = 9000 + 0 + 743 = 9743
            const expected = Math.max(0, 10000 - 1000) + 0 + Math.round(9000 * 0.0825);
            expect(result.totalCents).toBe(expected);
        });

        test("SAVE20 should apply 20% discount", async () => {
            // Given: subtotal = 10000 cents
            const result = await service.createOrder({
                userEmail: "test@example.com",
                currency: "USD",
                items: [{ sku: "A-1", qty: 1, price: 100.0 }],
                couponCode: "SAVE20",
            });

            // Then: discount = floor(10000 * 0.2) = 2000
            // taxable = 10000 - 2000 = 8000
            // tax = round(8000 * 0.0825) = 660
            // total = 8000 + 0 + 660 = 8660
            const expected = Math.max(0, 10000 - 2000) + 0 + Math.round(8000 * 0.0825);
            expect(result.totalCents).toBe(expected);
        });

        test("WELCOME coupon should apply 5% discount but cap at 1500 cents", async () => {
            // Given: subtotal = $500 = 50000 cents
            // 5% of 50000 = 2500, capped at 1500
            const result = await service.createOrder({
                userEmail: "test@example.com",
                currency: "USD",
                items: [{ sku: "A-1", qty: 5, price: 100.0 }],
                couponCode: "WELCOME",
            });

            // Then: discount = min(1500, floor(50000 * 0.05)) = 1500
            // taxable = 50000 - 1500 = 48500
            // shipping = 0 (>= 5000)
            // tax = round(48500 * 0.0825) = 4001
            // total = 48500 + 0 + 4001 = 52501
            const discount = Math.min(1500, Math.floor(50000 * 0.05));
            const taxable = 50000 - discount;
            const expected = Math.max(0, 50000 - discount) + 0 + Math.round(taxable * 0.0825);
            expect(result.totalCents).toBe(expected);
        });

        test("WELCOME coupon below cap should give exactly 5%", async () => {
            // Given: subtotal = $100 = 10000 cents
            // 5% of 10000 = 500, cap = 1500 - no cap hit
            const result = await service.createOrder({
                userEmail: "test@example.com",
                currency: "USD",
                items: [{ sku: "A-1", qty: 1, price: 100.0 }],
                couponCode: "WELCOME",
            });

            // Then: discount = min(1500, 500) = 500
            const discount = Math.min(1500, Math.floor(10000 * 0.05));
            const taxable = 10000 - discount;
            const expected = Math.max(0, 10000 - discount) + 0 + Math.round(taxable * 0.0825);
            expect(result.totalCents).toBe(expected);
        });

        test("should throw VALIDATION error for unknown coupon", async () => {
            // Given / When / Then
            await expect(
                service.createOrder({
                    userEmail: "test@example.com",
                    currency: "USD",
                    items: [{ sku: "A-1", qty: 1, price: 10.0 }],
                    couponCode: "DOESNOTEXIST",
                })
            ).rejects.toThrow("VALIDATION: unknown coupon");
        });

        test("coupon should be case-insensitive and trimmed", async () => {
            // Given: " save10 " should work as "SAVE10"
            const resultTrimmed = await service.createOrder({
                userEmail: "test@example.com",
                currency: "USD",
                items: [{ sku: "A-1", qty: 1, price: 100.0 }],
                couponCode: "  save10  ",
            });

            const resultNormal = await service.createOrder({
                userEmail: "test@example.com",
                currency: "USD",
                items: [{ sku: "A-1", qty: 1, price: 100.0 }],
                couponCode: "SAVE10",
            });

            // Then
            expect(resultTrimmed.totalCents).toBe(resultNormal.totalCents);
        });

        test("FREESHIP coupon should result in zero discount (shipping handled separately)", async () => {
            // Given
            const result = await service.createOrder({
                userEmail: "test@example.com",
                currency: "USD",
                items: [{ sku: "A-1", qty: 1, price: 30.0 }],
                couponCode: "FREESHIP",
            });

            // Then: discount = 0, order still goes through
            // subtotal = 3000, shipping = 799 (< 5000), taxable = 3000
            // tax = round(3000 * 0.0825) = 248
            // total = 3000 + 799 + 248 = 4047
            expect(result.totalCents).toBe(3000 + 799 + Math.round(3000 * 0.0825));
            expect(result.payment.status).toBe("approved");
        });
    });


    // 8.3 Shipping


    describe("Shipping", () => {
        beforeEach(() => {
            (mockPaymentClient.charge as jest.Mock).mockResolvedValue({
                status: "approved",
                transactionId: "tx_ship",
            });
            (mockEmailClient.send as jest.Mock).mockResolvedValue(undefined);
        });

        test("shipping should be free when subtotal >= 5000 cents ($50)", async () => {
            // Given: $50 = 5000 cents - free shipping
            const result = await service.createOrder({
                userEmail: "test@example.com",
                currency: "USD",
                items: [{ sku: "A-1", qty: 1, price: 50.0 }],
            });

            // Then: subtotal = 5000, shipping = 0, tax = round(5000 * 0.0825) = 413
            // total = 5000 + 0 + 413 = 5413
            expect(result.totalCents).toBe(5000 + Math.round(5000 * 0.0825));
        });

        test("shipping should be 799 cents for USD when subtotal < 5000", async () => {
            // Given: $30 = 3000 cents
            const result = await service.createOrder({
                userEmail: "test@example.com",
                currency: "USD",
                items: [{ sku: "A-1", qty: 1, price: 30.0 }],
            });

            // Then: subtotal = 3000, shipping = 799, taxable = 3000, tax = 248
            // total = 3000 + 799 + 248 = 4047
            expect(result.totalCents).toBe(3000 + 799 + Math.round(3000 * 0.0825));
        });

        test("shipping should be 699 cents for EUR when subtotal < 5000", async () => {
            // Given: 30 EUR = 3000 cents
            const result = await service.createOrder({
                userEmail: "test@example.com",
                currency: "EUR",
                items: [{ sku: "A-1", qty: 1, price: 30.0 }],
            });

            // Then: subtotal = 3000, shipping = 699, taxable = 3000, tax = round(3000 * 0.20) = 600
            // total = 3000 + 699 + 600 = 4299
            expect(result.totalCents).toBe(3000 + 699 + Math.round(3000 * 0.20));
        });

        test("USD and EUR should have different shipping cost", async () => {
            // Given
            const resultUSD = await service.createOrder({
                userEmail: "test@example.com",
                currency: "USD",
                items: [{ sku: "A-1", qty: 1, price: 30.0 }],
            });

            const resultEUR = await service.createOrder({
                userEmail: "test@example.com",
                currency: "EUR",
                items: [{ sku: "A-1", qty: 1, price: 30.0 }],
            });

            // Then: different totals due to shipping + tax rate difference
            expect(resultUSD.totalCents).not.toBe(resultEUR.totalCents);
        });
    });


    // 8.4 Tax


    describe("Tax", () => {
        beforeEach(() => {
            (mockPaymentClient.charge as jest.Mock).mockResolvedValue({
                status: "approved",
                transactionId: "tx_tax",
            });
            (mockEmailClient.send as jest.Mock).mockResolvedValue(undefined);
        });

        test("EUR should apply 20% VAT", async () => {
            // Given: 100 EUR = 10000 cents, free shipping (>= 5000)
            const result = await service.createOrder({
                userEmail: "test@example.com",
                currency: "EUR",
                items: [{ sku: "A-1", qty: 1, price: 100.0 }],
            });

            // Then: taxable = 10000, tax = round(10000 * 0.20) = 2000
            // total = 10000 + 0 + 2000 = 12000
            expect(result.totalCents).toBe(10000 + Math.round(10000 * 0.20));
        });

        test("USD should apply 8.25% tax", async () => {
            // Given: $100 = 10000 cents, free shipping (>= 5000)
            const result = await service.createOrder({
                userEmail: "test@example.com",
                currency: "USD",
                items: [{ sku: "A-1", qty: 1, price: 100.0 }],
            });

            // Then: taxable = 10000, tax = round(10000 * 0.0825) = 825
            // total = 10000 + 0 + 825 = 10825
            expect(result.totalCents).toBe(10000 + Math.round(10000 * 0.0825));
        });

        test("tax should be 0 when taxable <= 0", async () => {
            // Given: small subtotal with discount
            const result = await service.createOrder({
                userEmail: "test@example.com",
                currency: "USD",
                items: [{ sku: "A-1", qty: 1, price: 5.0 }],
                couponCode: "SAVE20",
            });

            // Then: totalCents >= 0
            expect(result.totalCents).toBeGreaterThanOrEqual(0);
        });
    });


    // 8.5 Risk rules


    describe("Risk Rules", () => {
        test("should reject email from @tempmail.com", async () => {
            // Given
            const orderData = {
                userEmail: "user@tempmail.com",
                currency: "USD" as const,
                items: [{ sku: "A-1", qty: 1, price: 10.0 }],
            };

            // When / Then
            await expect(service.createOrder(orderData))
                .rejects
                .toThrow("RISK: tempmail is not allowed");

            expect(mockPaymentClient.charge).not.toHaveBeenCalled();
            expect(mockEmailClient.send).not.toHaveBeenCalled();
        });

        test("should reject order when total > 200000 cents ($2000)", async () => {
            // Given: $2500 = 250000 cents + tax
            const orderData = {
                userEmail: "test@example.com",
                currency: "USD" as const,
                items: [{ sku: "A-1", qty: 1, price: 2500.0 }],
            };

            // When / Then
            await expect(service.createOrder(orderData))
                .rejects
                .toThrow("RISK: amount too high");

            expect(mockPaymentClient.charge).not.toHaveBeenCalled();
        });

        test("should reject email with + alias when total > 50000 cents", async () => {
            // Given: $600 = 60000 cents + tax > 50000
            const orderData = {
                userEmail: "user+alias@example.com",
                currency: "USD" as const,
                items: [{ sku: "A-1", qty: 1, price: 600.0 }],
            };

            // When / Then
            await expect(service.createOrder(orderData))
                .rejects
                .toThrow("RISK: plus-alias high amount");

            expect(mockPaymentClient.charge).not.toHaveBeenCalled();
        });

        test("should allow email with + alias when total <= 50000 cents", async () => {
            // Given: $30 = 3000 cents + shipping + tax - well under 50000
            (mockPaymentClient.charge as jest.Mock).mockResolvedValue({
                status: "approved",
                transactionId: "tx_plus_ok",
            });
            (mockEmailClient.send as jest.Mock).mockResolvedValue(undefined);

            const result = await service.createOrder({
                userEmail: "user+alias@example.com",
                currency: "USD",
                items: [{ sku: "A-1", qty: 1, price: 30.0 }],
            });

            // Then
            expect(result.payment.status).toBe("approved");
            expect(mockPaymentClient.charge).toHaveBeenCalledTimes(1);
        });
    });


    // 8.6 Payment + Email behavior


    describe("Payment + Email behavior", () => {
        test("should throw PAYMENT_DECLINED and NOT send email when payment is declined", async () => {
            // Given
            (mockPaymentClient.charge as jest.Mock).mockResolvedValue({
                status: "declined",
                declineReason: "Insufficient funds",
            });

            const orderData = {
                userEmail: "test@example.com",
                currency: "USD" as const,
                items: [{ sku: "A-1", qty: 1, price: 10.0 }],
            };

            // When / Then
            await expect(service.createOrder(orderData))
                .rejects
                .toThrow("PAYMENT_DECLINED: Insufficient funds");

            // And: email must NOT be sent on declined payment
            expect(mockEmailClient.send).not.toHaveBeenCalled();
        });

        test("should throw PAYMENT_DECLINED with 'unknown' when no declineReason", async () => {
            // Given
            (mockPaymentClient.charge as jest.Mock).mockResolvedValue({
                status: "declined",
            });

            // When / Then
            await expect(
                service.createOrder({
                    userEmail: "test@example.com",
                    currency: "USD",
                    items: [{ sku: "A-1", qty: 1, price: 10.0 }],
                })
            ).rejects.toThrow("PAYMENT_DECLINED: unknown");

            expect(mockEmailClient.send).not.toHaveBeenCalled();
        });

        test("should send confirmation email exactly once on approved payment", async () => {
            // Given
            (mockPaymentClient.charge as jest.Mock).mockResolvedValue({
                status: "approved",
                transactionId: "tx_email_test",
            });
            (mockEmailClient.send as jest.Mock).mockResolvedValue(undefined);

            // When
            await service.createOrder({
                userEmail: "buyer@example.com",
                currency: "USD",
                items: [{ sku: "A-1", qty: 1, price: 10.0 }],
            });

            // Then
            expect(mockEmailClient.send).toHaveBeenCalledTimes(1);

            const [to, subject, body] = (mockEmailClient.send as jest.Mock).mock.calls[0];
            expect(to).toBe("buyer@example.com");
            expect(subject).toContain("confirmed");
            expect(body).toContain("Total:");
            expect(body).toContain("A-1");
        });

        test("paymentClient.charge should be called with correct totalCents, currency, orderId", async () => {
            // Given
            (mockPaymentClient.charge as jest.Mock).mockResolvedValue({
                status: "approved",
                transactionId: "tx_verify",
            });
            (mockEmailClient.send as jest.Mock).mockResolvedValue(undefined);

            // When
            const result = await service.createOrder({
                userEmail: "test@example.com",
                currency: "EUR",
                items: [{ sku: "A-1", qty: 2, price: 10.0 }],
            });

            // Then
            expect(mockPaymentClient.charge).toHaveBeenCalledTimes(1);

            const [amountCents, currency, orderId] = (mockPaymentClient.charge as jest.Mock).mock.calls[0];
            expect(amountCents).toBe(result.totalCents);
            expect(currency).toBe("EUR");
            expect(orderId).toBe(result.order.id);
            expect(orderId.startsWith("ord_")).toBe(true);
        });
    });


    // 8.7 Edge cases


    describe("Edge Cases", () => {
        beforeEach(() => {
            (mockPaymentClient.charge as jest.Mock).mockResolvedValue({
                status: "approved",
                transactionId: "tx_edge",
            });
            (mockEmailClient.send as jest.Mock).mockResolvedValue(undefined);
        });

        test("should round cents correctly for fractional prices (e.g. 3.33)", async () => {
            // Given: price 3.33 - round(3.33 * 100) = 333 cents per unit, qty 3 - 999 cents
            const result = await service.createOrder({
                userEmail: "test@example.com",
                currency: "USD",
                items: [{ sku: "A-1", qty: 3, price: 3.33 }],
            });

            // Then: totalCents should be an integer
            expect(Number.isInteger(result.totalCents)).toBe(true);
            expect(result.totalCents).toBeGreaterThan(0);
        });

        test("should calculate correct subtotal for multiple items", async () => {
            // Given: 2*$10 + 1*$15 + 3*$5 = 2000 + 1500 + 1500 = 5000 cents
            const result = await service.createOrder({
                userEmail: "test@example.com",
                currency: "USD",
                items: [
                    { sku: "A-1", qty: 2, price: 10.0 },
                    { sku: "B-2", qty: 1, price: 15.0 },
                    { sku: "C-3", qty: 3, price: 5.0 },
                ],
            });

            // Then: subtotal = 5000, free shipping, tax = round(5000 * 0.0825) = 413
            // total = 5000 + 0 + 413 = 5413
            expect(result.totalCents).toBe(5000 + Math.round(5000 * 0.0825));
        });

        test("totalCents should never be negative even with discount", async () => {
            // Given: small subtotal with discount
            const result = await service.createOrder({
                userEmail: "test@example.com",
                currency: "USD",
                items: [{ sku: "A-1", qty: 1, price: 5.0 }],
                couponCode: "SAVE20",
            });

            // Then
            expect(result.totalCents).toBeGreaterThanOrEqual(0);
        });

        test("order items should be a shallow copy (not same reference)", async () => {
            // Given
            const originalItems = [{ sku: "A-1", qty: 1, price: 10.0 }];

            const result = await service.createOrder({
                userEmail: "test@example.com",
                currency: "USD",
                items: originalItems,
            });

            // Then
            expect(result.order.items).not.toBe(originalItems);
            expect(result.order.items).toEqual(originalItems);
        });

        test("order should have correct normalized email and generated id", async () => {
            // Given
            const result = await service.createOrder({
                userEmail: "  Test@EXAMPLE.com  ",
                currency: "USD",
                items: [{ sku: "A-1", qty: 1, price: 10.0 }],
            });

            // Then
            expect(result.order.userEmail).toBe("test@example.com");
            expect(result.order.id).toMatch(/^ord_[a-f0-9]+$/);
            expect(result.order.createdAtIso).toBeDefined();
        });

        test("email body should contain item SKUs and formatted EUR total", async () => {
            // Given
            (mockEmailClient.send as jest.Mock).mockResolvedValue(undefined);

            await service.createOrder({
                userEmail: "test@example.com",
                currency: "EUR",
                items: [
                    { sku: "WIDGET-X", qty: 2, price: 25.0 },
                    { sku: "GADGET-Y", qty: 1, price: 50.0 },
                ],
            });

            // Then
            const [, , body] = (mockEmailClient.send as jest.Mock).mock.calls[0];
            expect(body).toContain("WIDGET-X");
            expect(body).toContain("GADGET-Y");
            expect(body).toContain("Total:");
            expect(body).toContain("\u20AC"); // euro sign
        });
    });
});