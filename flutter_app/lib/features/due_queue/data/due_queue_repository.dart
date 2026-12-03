import '../../../core/network/api_client.dart';
import '../domain/due_payment.dart';

/// Repository handling classified due invoices and duplicate-safe drafting.
class DueQueueRepository {
  DueQueueRepository({required this._apiClient});

  final PayPulseApiClient _apiClient;

  Future<List<DuePaymentItem>> fetchDuePayments({
    String reminderType = 'all',
    int upcomingDays = 3,
  }) async {
    final data = await _apiClient.getJson(
      '/payments/due',
      queryParameters: {
        'reminder_type': reminderType,
        'upcoming_days': '$upcomingDays',
      },
    );
    final rawList = data['eligible_payments'];
    if (rawList is! List) return const [];
    return rawList
        .whereType<Map<String, dynamic>>()
        .map(DuePaymentItem.fromJson)
        .toList(growable: false);
  }

  Future<DraftCreationResult> createDrafts({int upcomingDays = 3}) async {
    final data = await _apiClient.postJson(
      '/reminders/drafts',
      body: {'upcoming_days': upcomingDays},
    );
    return DraftCreationResult.fromJson(data);
  }
}
