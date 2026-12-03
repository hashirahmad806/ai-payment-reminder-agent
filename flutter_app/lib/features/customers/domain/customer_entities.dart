/// Domain entities for customers and per-customer invoice ledgers.
class CustomerRecord {
  const CustomerRecord({
    required this.customerId,
    required this.fullName,
    required this.phone,
    this.email,
  });

  final String customerId;
  final String fullName;
  final String phone;
  final String? email;

  factory CustomerRecord.fromJson(Map<String, dynamic> json) {
    return CustomerRecord(
      customerId: (json['customer_id'] ?? '').toString(),
      fullName: (json['full_name'] ?? '').toString(),
      phone: (json['phone'] ?? '').toString(),
      email: json['email']?.toString(),
    );
  }
}

class PaymentRecord {
  const PaymentRecord({
    required this.paymentId,
    required this.customerId,
    required this.invoiceNumber,
    required this.amount,
    required this.currency,
    required this.dueDate,
    required this.status,
    this.paidDate,
  });

  final String paymentId;
  final String customerId;
  final String invoiceNumber;
  final double amount;
  final String currency;
  final String dueDate;
  final String status;
  final String? paidDate;

  factory PaymentRecord.fromJson(Map<String, dynamic> json) {
    final rawAmt = json['amount'];
    return PaymentRecord(
      paymentId: (json['payment_id'] ?? '').toString(),
      customerId: (json['customer_id'] ?? '').toString(),
      invoiceNumber: (json['invoice_number'] ?? '').toString(),
      amount: rawAmt is num ? rawAmt.toDouble() : double.tryParse('$rawAmt') ?? 0.0,
      currency: (json['currency'] ?? 'PKR').toString(),
      dueDate: (json['due_date'] ?? '').toString(),
      status: (json['status'] ?? 'pending').toString(),
      paidDate: json['paid_date']?.toString(),
    );
  }
}

class CustomerLedger {
  const CustomerLedger({
    required this.customer,
    required this.payments,
  });

  final CustomerRecord customer;
  final List<PaymentRecord> payments;
}
