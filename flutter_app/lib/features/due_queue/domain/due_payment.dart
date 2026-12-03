/// Domain models for GET /payments/due and POST /reminders/drafts.
class DuePaymentItem {
  const DuePaymentItem({
    required this.paymentId,
    required this.customerId,
    required this.customerName,
    required this.phone,
    required this.invoiceNumber,
    required this.amount,
    required this.dueDate,
    required this.reminderType,
  });

  final String paymentId;
  final String customerId;
  final String customerName;
  final String phone;
  final String invoiceNumber;
  final double amount;
  final String dueDate;
  final String reminderType;

  factory DuePaymentItem.fromJson(Map<String, dynamic> json) {
    final rawAmt = json['amount'];
    return DuePaymentItem(
      paymentId: (json['payment_id'] ?? '').toString(),
      customerId: (json['customer_id'] ?? '').toString(),
      customerName: (json['customer_name'] ?? '').toString(),
      phone: (json['phone'] ?? '').toString(),
      invoiceNumber: (json['invoice_number'] ?? '').toString(),
      amount: rawAmt is num ? rawAmt.toDouble() : double.tryParse('$rawAmt') ?? 0.0,
      dueDate: (json['due_date'] ?? '').toString(),
      reminderType: (json['reminder_type'] ?? 'upcoming').toString(),
    );
  }
}

class DraftCreationResult {
  const DraftCreationResult({
    required this.newReminders,
    required this.skippedDuplicates,
  });

  final int newReminders;
  final int skippedDuplicates;

  factory DraftCreationResult.fromJson(Map<String, dynamic> json) {
    return DraftCreationResult(
      newReminders: (json['new_reminders'] as num?)?.toInt() ?? 0,
      skippedDuplicates: (json['skipped_duplicates'] as num?)?.toInt() ?? 0,
    );
  }
}
