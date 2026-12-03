import 'dart:async';
import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:paypulse_mobile/core/errors/app_exception.dart';
import 'package:paypulse_mobile/core/network/api_client.dart';
import 'package:paypulse_mobile/core/utils/formatters.dart';
import 'package:paypulse_mobile/features/agent_chat/data/agent_repository.dart';
import 'package:paypulse_mobile/features/agent_chat/domain/agent_entities.dart';
import 'package:paypulse_mobile/features/reminders/data/reminders_repository.dart';
import 'package:paypulse_mobile/features/reminders/domain/reminder_entities.dart';

void main() {
  group('AppFormatters', () {
    test('formats PKR amounts, Pakistani phone numbers, and statuses cleanly', () {
      expect(AppFormatters.formatPkr(15000), 'PKR 15,000.00');
      expect(AppFormatters.formatPkr(0), 'PKR 0.00');
      expect(
        AppFormatters.formatPhoneDisplay('923294222504'),
        '+92 329 422 2504',
      );
      expect(
        AppFormatters.formatPhoneDisplay('03001234567'),
        '+92 300 123 4567',
      );
      expect(AppFormatters.statusLabel('due_today'), 'Due Today');
      expect(AppFormatters.statusLabel('mock_sent'), 'Mock Sent');
      expect(AppFormatters.statusLabel('accepted'), 'Meta Queued');
      expect(AppFormatters.statusLabel('delivered'), 'Delivered');

      final parsed = ReminderItem.fromJson({
        'reminder_id': 13,
        'customer_id': 'C022',
        'customer_name': 'Awais Ahmad',
        'phone': '+923294222504',
        'payment_id': 'P022',
        'invoice_number': 'INV-2026-022',
        'amount': 20000,
        'currency': 'PKR',
        'due_date': '2026-12-04',
        'payment_status': 'pending',
        'reminder_type': 'upcoming',
        'status': 'failed',
        'sent_at': '2026-12-03T05:20:00',
        'whatsapp_message_id': 'wamid.test',
        'delivery_status': 'failed',
        'failure_reason': 'Meta 131047: Re-engagement message',
      });
      expect(parsed.whatsappMessageId, 'wamid.test');
      expect(parsed.deliveryStatus, 'failed');
      expect(parsed.failureReason, contains('131047'));
    });
  });

  group('PayPulseApiClient', () {
    test('injects X-API-Key header and maps 401 responses to AppException', () async {
      String? capturedKey;
      final client = PayPulseApiClient(
        baseUrl: 'https://example.test/',
        apiKey: 'secret-demo-key',
        httpClient: MockClient((request) async {
          capturedKey = request.headers['X-API-Key'];
          if (request.url.path == '/reports/summary') {
            return http.Response(
              jsonEncode({'detail': 'Invalid or missing X-API-Key header.'}),
              401,
            );
          }
          return http.Response(jsonEncode({'status': 'healthy'}), 200);
        }),
      );

      final ok = await client.getJson('/health');
      expect(ok['status'], 'healthy');
      expect(capturedKey, 'secret-demo-key');

      await expectLater(
        () => client.getJson('/reports/summary'),
        throwsA(
          isA<AppException>().having((e) => e.isUnauthorized, '401', isTrue),
        ),
      );
    });

    test('parses fragmented SSE chunks cleanly across boundaries', () async {
      final controller = StreamController<List<int>>();
      final client = PayPulseApiClient(
        baseUrl: 'https://example.test',
        httpClient: _StreamFakeClient(controller.stream),
      );

      final futureEvents = client
          .postSseJsonStream(
            '/agent/chat/stream',
            body: {'instruction': 'hello', 'history': []},
          )
          .toList();

      controller.add(utf8.encode('data: {"type":"status","stage":"thinking","la'));
      controller.add(utf8.encode('bel":"Thinking..."}\n\ndata: {"type":"tool_'));
      controller.add(
        utf8.encode(
          'start","tool":"lookup_customer_tool","tool_call_id":"tc1","label":"Running..."}\n\n',
        ),
      );
      controller.add(
        utf8.encode(
          'data: {"type":"done","reply":"Found C022","tool_count":1,"elapsed_seconds":1.2}\n\ndata: [DONE]\n\n',
        ),
      );
      await controller.close();

      final events = await futureEvents;
      expect(events, hasLength(3));
      expect(events[0]['type'], 'status');
      expect(events[1]['tool'], 'lookup_customer_tool');
      expect(events[2]['reply'], 'Found C022');
    });
  });

  group('Domain & Safety Invariants', () {
    test('RemindersRepository rejects approval when reviewerConfirmed is false', () async {
      var httpCalled = false;
      final repo = RemindersRepository(
        apiClient: PayPulseApiClient(
          baseUrl: 'https://example.test',
          httpClient: MockClient((_) async {
            httpCalled = true;
            return http.Response('{}', 200);
          }),
        ),
      );

      await expectLater(
        () => repo.submitApproval(
          reminderId: 13,
          decision: 'approved',
          reviewerConfirmed: false,
        ),
        throwsA(isA<AppException>()),
      );
      expect(httpCalled, isFalse);
    });

    test('RemindersRepository sends dry_run=true by default', () async {
      late Map<String, dynamic> sentBody;
      final repo = RemindersRepository(
        apiClient: PayPulseApiClient(
          baseUrl: 'https://example.test',
          httpClient: MockClient((request) async {
            sentBody = jsonDecode(request.body) as Map<String, dynamic>;
            return http.Response(
              jsonEncode({
                'dry_run': true,
                'total': 1,
                'sent': 1,
                'failed': 0,
                'errors': [],
                'results': [],
              }),
              200,
            );
          }),
        ),
      );

      final summary = await repo.sendReminders();
      expect(sentBody['dry_run'], isTrue);
      expect(summary.dryRun, isTrue);
    });

    test('AgentRepository compacts history to last 6 non-error turns', () {
      final repo = AgentRepository(
        apiClient: PayPulseApiClient(
          baseUrl: 'https://example.test',
          httpClient: MockClient((_) async => http.Response('{}', 200)),
        ),
      );

      final turns = List<ChatMessageItem>.generate(
        10,
        (i) => ChatMessageItem(
          id: 'm$i',
          role: i.isEven ? ChatRole.user : ChatRole.assistant,
          content: 'Turn $i',
          isError: i == 3,
        ),
      );

      final compacted = repo.compactHistory(turns);
      expect(compacted, hasLength(6));
      expect(compacted.first['content'], 'Turn 4');
      expect(compacted.last['content'], 'Turn 9');
    });
  });
}

class _StreamFakeClient extends http.BaseClient {
  _StreamFakeClient(this.stream);
  final Stream<List<int>> stream;

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    return http.StreamedResponse(stream, 200);
  }
}
