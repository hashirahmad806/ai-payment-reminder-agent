import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:paypulse_mobile/app.dart';
import 'package:paypulse_mobile/core/network/api_client.dart';
import 'package:paypulse_mobile/core/storage/connection_storage.dart';

class _InMemoryStorage implements ConnectionStorage {
  _InMemoryStorage({
    this.apiKey = 'test-key',
  });

  String baseUrl = 'https://ai-payment-reminder-agent.onrender.com';
  String apiKey;

  @override
  Future<void> clearApiKey() async => apiKey = '';

  @override
  Future<StoredConnection> load() async =>
      StoredConnection(baseUrl: baseUrl, apiKey: apiKey);

  @override
  Future<void> save({required String baseUrl, required String apiKey}) async {
    this.baseUrl = baseUrl;
    this.apiKey = apiKey;
  }
}

http.Client _buildMockBackendClient({bool unauthorized = false}) {
  return MockClient((request) async {
    if (request.url.path == '/') {
      return http.Response(
        jsonEncode({
          'service': 'AI WhatsApp Payment Reminder Agent',
          'status': 'ok',
          'api_key_protected': unauthorized,
          'llm_configured': true,
          'llm_provider': 'groq',
          'llm_model': 'openai/gpt-oss-120b',
          'whatsapp_configured': true,
        }),
        200,
      );
    }
    if (request.url.path == '/health') {
      return http.Response(
        jsonEncode({
          'status': 'healthy',
          'database': 'ok',
          'llm_configured': true,
          'llm_provider': 'groq',
          'llm_model': 'openai/gpt-oss-120b',
          'whatsapp_configured': true,
        }),
        200,
      );
    }
    if (unauthorized) {
      return http.Response(
        jsonEncode({'detail': 'Invalid or missing X-API-Key header.'}),
        401,
      );
    }
    if (request.url.path == '/reports/summary') {
      return http.Response(
        jsonEncode({
          'total_payments': 22,
          'payments_by_status': {'pending': 17, 'overdue': 11, 'paid': 5},
          'total_outstanding_amount': 341000.0,
          'total_reminders': 14,
          'reminders_by_status': {'pending': 11, 'approved': 1, 'sent': 1, 'failed': 1},
          'pending_approval_count': 11,
          'approved_ready_to_send_count': 1,
        }),
        200,
      );
    }
    if (request.url.path == '/payments/due') {
      return http.Response(
        jsonEncode({
          'reminder_type': 'all',
          'count': 1,
          'eligible_payments': [
            {
              'payment_id': 'P022',
              'customer_id': 'C022',
              'customer_name': 'Awais Ahmad',
              'phone': '+92 329 422 2504',
              'invoice_number': 'INV-2026-022',
              'amount': 20000.0,
              'due_date': '2026-12-04',
              'reminder_type': 'upcoming',
            }
          ],
        }),
        200,
      );
    }
    if (request.url.path == '/reminders') {
      return http.Response(
        jsonEncode({
          'status': 'all',
          'count': 2,
          'reminders': [
            {
              'reminder_id': 14,
              'customer_id': 'C005',
              'customer_name': 'Fatima Noor',
              'phone': '+92 303 456 7890',
              'payment_id': 'P005',
              'invoice_number': 'INV-2026-005',
              'amount': 18500.0,
              'currency': 'PKR',
              'due_date': '2026-12-05',
              'payment_status': 'pending',
              'reminder_type': 'upcoming',
              'status': 'pending',
              'sent_at': null,
              'message': 'Hello Fatima Noor, friendly reminder for INV-2026-005.',
            },
            {
              'reminder_id': 13,
              'customer_id': 'C022',
              'customer_name': 'Awais Ahmad',
              'phone': '+92 329 422 2504',
              'payment_id': 'P022',
              'invoice_number': 'INV-2026-022',
              'amount': 20000.0,
              'currency': 'PKR',
              'due_date': '2026-12-04',
              'payment_status': 'pending',
              'reminder_type': 'upcoming',
              'status': 'approved',
              'sent_at': null,
              'message': 'Hello Awais Ahmad, friendly reminder for INV-2026-022.',
            }
          ],
        }),
        200,
      );
    }
    if (request.url.path == '/reminders/14/approval') {
      return http.Response(
        jsonEncode({
          'reminder_id': 14,
          'payment_id': 'P005',
          'customer_id': 'C005',
          'reminder_type': 'upcoming',
          'status': 'approved',
        }),
        200,
      );
    }
    if (request.url.path == '/reminders/send') {
      return http.Response(
        jsonEncode({
          'dry_run': true,
          'total': 1,
          'sent': 1,
          'failed': 0,
          'errors': [],
          'results': [
            {
              'reminder_id': 13,
              'customer_name': 'Awais Ahmad',
              'recipient': '923294222504',
              'status': 'dry_run',
            }
          ],
        }),
        200,
      );
    }
    if (request.url.path == '/customers') {
      return http.Response(
        jsonEncode({
          'query': '',
          'count': 1,
          'customers': [
            {
              'customer_id': 'C022',
              'full_name': 'Awais Ahmad',
              'phone': '+92 329 422 2504',
              'email': 'awais.ahmad@example.com',
            }
          ],
        }),
        200,
      );
    }
    if (request.url.path == '/agent/chat') {
      return http.Response(
        jsonEncode({
          'reply':
              '| Customer ID | Full Name | Amount (PKR) | Status |\n|---|---|---|---|\n| C022 | Awais Ahmad | 20,000.00 | pending |',
        }),
        200,
      );
    }
    return http.Response('{}', 200);
  });
}

void main() {
  testWidgets(
    'renders mobile shell tabs, approval gate, dry-run dispatch, and agent Markdown table without overflow',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(() => tester.view.resetPhysicalSize());

      await tester.pumpWidget(
        PayPulseApp(
          allowGoogleFonts: false,
          connectionStorage: _InMemoryStorage(),
          apiClient: PayPulseApiClient(httpClient: _buildMockBackendClient()),
        ),
      );
      await tester.pumpAndSettle();

      // Overview KPI loaded
      expect(find.text('PKR 341,000.00'), findsOneWidget);
      expect(find.text('API Ready'), findsOneWidget);

      // Navigate to Reminders tab & verify approval checkbox gate
      await tester.tap(find.text('Reminders'));
      await tester.pumpAndSettle();
      expect(find.textContaining('#14 · Fatima Noor'), findsOneWidget);

      await tester.tap(find.text('Review & Approve'));
      await tester.pumpAndSettle();

      // Approve button disabled until checkbox ticked
      final approveBtnBefore = tester.widget<OutlinedButton>(
        find.ancestor(
          of: find.text('Approve Reminder'),
          matching: find.byType(OutlinedButton),
        ),
      );
      expect(approveBtnBefore.onPressed, isNull);

      await tester.tap(find.byType(Checkbox));
      await tester.pumpAndSettle();

      final approveBtnAfter = tester.widget<OutlinedButton>(
        find.ancestor(
          of: find.text('Approve Reminder'),
          matching: find.byType(OutlinedButton),
        ),
      );
      expect(approveBtnAfter.onPressed, isNotNull);

      await tester.tap(find.text('Approve Reminder'));
      await tester.pumpAndSettle();

      // Navigate to Agent tab & test starter prompt Markdown table rendering
      await tester.tap(find.text('Agent'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Show overdue payments'));
      await tester.pumpAndSettle();

      expect(find.text('Awais Ahmad'), findsOneWidget);
      expect(find.text('20,000.00'), findsOneWidget);
    },
  );

  testWidgets('displays 401 X-API-Key recovery card when backend rejects missing key', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(() => tester.view.resetPhysicalSize());

    await tester.pumpWidget(
      PayPulseApp(
        allowGoogleFonts: false,
        connectionStorage: _InMemoryStorage(apiKey: ''),
        apiClient: PayPulseApiClient(
          httpClient: _buildMockBackendClient(unauthorized: true),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('X-API-Key Required (401)'), findsOneWidget);
    expect(find.text('Configure X-API-Key'), findsOneWidget);
  });
}
