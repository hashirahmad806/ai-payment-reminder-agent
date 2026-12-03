/// Domain models for reminders, explicit human approval, and WhatsApp dispatch.
class ReminderItem {
  const ReminderItem({
    required this.reminderId,
    required this.customerId,
    required this.customerName,
    required this.phone,
    required this.paymentId,
    required this.invoiceNumber,
    required this.amount,
    required this.currency,
    required this.dueDate,
    required this.paymentStatus,
    required this.reminderType,
    required this.status,
    required this.sentAt,
    this.whatsappMessageId,
    this.deliveryStatus,
    this.failureReason,
    this.message,
  });

  final int reminderId;
  final String customerId;
  final String customerName;
  final String phone;
  final String paymentId;
  final String invoiceNumber;
  final double amount;
  final String currency;
  final String dueDate;
  final String paymentStatus;
  final String reminderType;
  final String status;
  final String? sentAt;
  final String? whatsappMessageId;
  final String? deliveryStatus;
  final String? failureReason;
  final String? message;

  factory ReminderItem.fromJson(Map<String, dynamic> json) {
    final rawAmt = json['amount'];
    return ReminderItem(
      reminderId: (json['reminder_id'] as num?)?.toInt() ?? 0,
      customerId: (json['customer_id'] ?? '').toString(),
      customerName: (json['customer_name'] ?? '').toString(),
      phone: (json['phone'] ?? '').toString(),
      paymentId: (json['payment_id'] ?? '').toString(),
      invoiceNumber: (json['invoice_number'] ?? '').toString(),
      amount: rawAmt is num ? rawAmt.toDouble() : double.tryParse('$rawAmt') ?? 0.0,
      currency: (json['currency'] ?? 'PKR').toString(),
      dueDate: (json['due_date'] ?? '').toString(),
      paymentStatus: (json['payment_status'] ?? 'pending').toString(),
      reminderType: (json['reminder_type'] ?? 'upcoming').toString(),
      status: (json['status'] ?? 'pending').toString(),
      sentAt: json['sent_at']?.toString(),
      whatsappMessageId: json['whatsapp_message_id']?.toString(),
      deliveryStatus: json['delivery_status']?.toString(),
      failureReason: json['failure_reason']?.toString(),
      message: json['message']?.toString(),
    );
  }
}

class ApprovalResponse {
  const ApprovalResponse({
    required this.reminderId,
    required this.paymentId,
    required this.customerId,
    required this.reminderType,
    required this.status,
  });

  final int reminderId;
  final String paymentId;
  final String customerId;
  final String reminderType;
  final String status;

  factory ApprovalResponse.fromJson(Map<String, dynamic> json) {
    return ApprovalResponse(
      reminderId: (json['reminder_id'] as num?)?.toInt() ?? 0,
      paymentId: (json['payment_id'] ?? '').toString(),
      customerId: (json['customer_id'] ?? '').toString(),
      reminderType: (json['reminder_type'] ?? '').toString(),
      status: (json['status'] ?? '').toString(),
    );
  }
}

class DispatchResultItem {
  const DispatchResultItem({
    required this.reminderId,
    required this.customerName,
    required this.status,
    this.deliveryStatus,
    this.dispatchMode,
    this.deliveryNote,
    this.recipient,
    this.messageId,
    this.error,
  });

  final int reminderId;
  final String customerName;
  final String status;
  final String? deliveryStatus;
  final String? dispatchMode;
  final String? deliveryNote;
  final String? recipient;
  final String? messageId;
  final String? error;

  factory DispatchResultItem.fromJson(Map<String, dynamic> json) {
    return DispatchResultItem(
      reminderId: (json['reminder_id'] as num?)?.toInt() ?? 0,
      customerName: (json['customer_name'] ?? '').toString(),
      status: (json['status'] ?? '').toString(),
      deliveryStatus: json['delivery_status']?.toString(),
      dispatchMode: json['dispatch_mode']?.toString(),
      deliveryNote: json['delivery_note']?.toString(),
      recipient: json['recipient']?.toString(),
      messageId: json['message_id']?.toString(),
      error: json['error']?.toString(),
    );
  }
}

class DispatchSummary {
  const DispatchSummary({
    required this.dryRun,
    required this.total,
    required this.sent,
    required this.failed,
    required this.errors,
    required this.results,
  });

  final bool dryRun;
  final int total;
  final int sent;
  final int failed;
  final List<String> errors;
  final List<DispatchResultItem> results;

  factory DispatchSummary.fromJson(Map<String, dynamic> json) {
    final rawErrors = json['errors'];
    final rawResults = json['results'];
    return DispatchSummary(
      dryRun: json['dry_run'] != false,
      total: (json['total'] as num?)?.toInt() ?? 0,
      sent: (json['sent'] as num?)?.toInt() ?? 0,
      failed: (json['failed'] as num?)?.toInt() ?? 0,
      errors: rawErrors is List
          ? rawErrors.map((e) => e.toString()).toList(growable: false)
          : const [],
      results: rawResults is List
          ? rawResults
              .whereType<Map<String, dynamic>>()
              .map(DispatchResultItem.fromJson)
              .toList(growable: false)
          : const [],
    );
  }
}
