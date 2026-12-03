import 'package:intl/intl.dart';

/// Deterministic formatting utilities shared across PayPulse screens.
class AppFormatters {
  AppFormatters._();

  static final NumberFormat _currencyFormatter = NumberFormat('#,##0.00', 'en_US');
  static final DateFormat _shortDateFormatter = DateFormat('MMM d, yyyy');

  static String formatPkr(num? amount) {
    final safeAmount = (amount ?? 0).toDouble();
    return 'PKR ${_currencyFormatter.format(safeAmount)}';
  }

  static String formatPhoneDisplay(String raw) {
    final cleaned = raw.trim();
    if (cleaned.isEmpty) return '-';
    final digits = cleaned.replaceAll(RegExp(r'\D'), '');
    if (digits.startsWith('92') && digits.length == 12) {
      return '+92 ${digits.substring(2, 5)} ${digits.substring(5, 8)} ${digits.substring(8)}';
    }
    if (digits.startsWith('0') && digits.length == 11) {
      return '+92 ${digits.substring(1, 4)} ${digits.substring(4, 7)} ${digits.substring(7)}';
    }
    return cleaned;
  }

  static String formatDateLabel(String? iso) {
    if (iso == null || iso.trim().isEmpty) return '-';
    final parsed = DateTime.tryParse(iso.trim());
    if (parsed == null) return iso;
    return _shortDateFormatter.format(parsed);
  }

  static String statusLabel(String status) {
    switch (status.trim().toLowerCase()) {
      case 'due_today':
      case 'due today':
        return 'Due Today';
      case 'mock_sent':
      case 'mock sent':
        return 'Mock Sent';
      case 'overdue':
        return 'Overdue';
      case 'upcoming':
        return 'Upcoming';
      case 'pending':
        return 'Pending';
      case 'approved':
        return 'Approved';
      case 'rejected':
        return 'Rejected';
      case 'sent':
        return 'Sent';
      case 'accepted':
        return 'Meta Queued';
      case 'delivered':
        return 'Delivered';
      case 'read':
        return 'Read';
      case 'failed':
        return 'Failed';
      case 'paid':
        return 'Paid';
      default:
        if (status.trim().isEmpty) return 'Unknown';
        final lower = status.trim().toLowerCase();
        return '${lower[0].toUpperCase()}${lower.substring(1)}';
    }
  }
}
