/// Domain model for GET /reports/summary.
class SummaryReport {
  const SummaryReport({
    required this.totalPayments,
    required this.paymentsByStatus,
    required this.totalOutstandingAmount,
    required this.totalReminders,
    required this.remindersByStatus,
    required this.pendingApprovalCount,
    required this.approvedReadyToSendCount,
  });

  final int totalPayments;
  final Map<String, int> paymentsByStatus;
  final double totalOutstandingAmount;
  final int totalReminders;
  final Map<String, int> remindersByStatus;
  final int pendingApprovalCount;
  final int approvedReadyToSendCount;

  static Map<String, int> _parseCounts(dynamic raw) {
    if (raw is! Map) return const {};
    return raw.map(
      (key, value) => MapEntry(
        key.toString(),
        value is num ? value.toInt() : int.tryParse(value.toString()) ?? 0,
      ),
    );
  }

  factory SummaryReport.fromJson(Map<String, dynamic> json) {
    final rawAmt = json['total_outstanding_amount'];
    return SummaryReport(
      totalPayments: (json['total_payments'] as num?)?.toInt() ?? 0,
      paymentsByStatus: _parseCounts(json['payments_by_status']),
      totalOutstandingAmount:
          rawAmt is num ? rawAmt.toDouble() : double.tryParse('$rawAmt') ?? 0.0,
      totalReminders: (json['total_reminders'] as num?)?.toInt() ?? 0,
      remindersByStatus: _parseCounts(json['reminders_by_status']),
      pendingApprovalCount:
          (json['pending_approval_count'] as num?)?.toInt() ?? 0,
      approvedReadyToSendCount:
          (json['approved_ready_to_send_count'] as num?)?.toInt() ?? 0,
    );
  }
}
