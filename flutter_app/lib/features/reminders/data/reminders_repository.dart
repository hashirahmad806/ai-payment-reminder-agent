import '../../../core/errors/app_exception.dart';
import '../../../core/network/api_client.dart';
import '../domain/reminder_entities.dart';

/// Repository enforcing human confirmation and dry-run defaults on reminder dispatch.
class RemindersRepository {
  RemindersRepository({required this._apiClient});

  final PayPulseApiClient _apiClient;

  Future<List<ReminderItem>> fetchReminders({
    String status = 'all',
    String? customerId,
    int limit = 100,
    bool includeMessage = true,
  }) async {
    final params = <String, String>{
      'status': status,
      'limit': '$limit',
      'include_message': '$includeMessage',
    };
    if (customerId != null && customerId.trim().isNotEmpty) {
      params['customer_id'] = customerId.trim();
    }
    final data = await _apiClient.getJson('/reminders', queryParameters: params);
    final rawList = data['reminders'];
    if (rawList is! List) return const [];
    return rawList
        .whereType<Map<String, dynamic>>()
        .map(ReminderItem.fromJson)
        .toList(growable: false);
  }

  Future<ApprovalResponse> submitApproval({
    required int reminderId,
    required String decision,
    required bool reviewerConfirmed,
    bool allowRetryFailed = false,
  }) async {
    if (!reviewerConfirmed) {
      throw const AppException(
        'Explicit human confirmation (reviewer_confirmed=true) is required before approving or rejecting.',
        statusCode: 400,
        kind: AppErrorKind.validation,
      );
    }
    final data = await _apiClient.postJson(
      '/reminders/$reminderId/approval',
      body: {
        'decision': decision,
        'reviewer_confirmed': true,
        'allow_retry_failed': allowRetryFailed,
      },
    );
    return ApprovalResponse.fromJson(data);
  }

  Future<DispatchSummary> sendReminders({
    bool dryRun = true,
    int? reminderId,
    String? templateName,
    String languageCode = 'en_US',
  }) async {
    final cleanedTemplate = templateName?.trim();
    final effectiveTemplate =
        (cleanedTemplate != null && cleanedTemplate.isNotEmpty)
            ? cleanedTemplate
            : null;
    final data = await _apiClient.postJson(
      '/reminders/send',
      body: {
        'dry_run': dryRun,
        'reminder_id': ?reminderId,
        'template_name': ?effectiveTemplate,
        'language_code': languageCode.trim().isEmpty ? 'en_US' : languageCode.trim(),
      },
    );
    return DispatchSummary.fromJson(data);
  }
}
