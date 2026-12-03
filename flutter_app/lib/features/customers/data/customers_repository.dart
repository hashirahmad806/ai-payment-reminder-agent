import '../../../core/network/api_client.dart';
import '../domain/customer_entities.dart';

/// Repository handling customer search and invoice history lookups.
class CustomersRepository {
  CustomersRepository({required this._apiClient});

  final PayPulseApiClient _apiClient;

  Future<List<CustomerRecord>> searchCustomers({String query = ''}) async {
    final cleaned = query.trim();
    final data = await _apiClient.getJson(
      '/customers',
      queryParameters: cleaned.isEmpty ? null : {'q': cleaned},
    );
    final rawList = data['customers'];
    if (rawList is! List) return const [];
    return rawList
        .whereType<Map<String, dynamic>>()
        .map(CustomerRecord.fromJson)
        .toList(growable: false);
  }

  Future<CustomerLedger> fetchCustomerLedger(String customerId) async {
    final data = await _apiClient.getJson('/customers/$customerId/payments');
    final rawCustomer = data['customer'];
    final rawPayments = data['payments'];
    final customer = rawCustomer is Map<String, dynamic>
        ? CustomerRecord.fromJson(rawCustomer)
        : CustomerRecord(customerId: customerId, fullName: customerId, phone: '');
    final payments = rawPayments is List
        ? rawPayments
            .whereType<Map<String, dynamic>>()
            .map(PaymentRecord.fromJson)
            .toList(growable: false)
        : const <PaymentRecord>[];
    return CustomerLedger(customer: customer, payments: payments);
  }
}
