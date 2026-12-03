import '../../../core/network/api_client.dart';
import '../domain/summary_report.dart';

/// Repository fetching aggregate portfolio & reminder metrics.
class OverviewRepository {
  OverviewRepository({required this._apiClient});

  final PayPulseApiClient _apiClient;

  Future<SummaryReport> fetchSummary() async {
    final data = await _apiClient.getJson('/reports/summary');
    return SummaryReport.fromJson(data);
  }
}
