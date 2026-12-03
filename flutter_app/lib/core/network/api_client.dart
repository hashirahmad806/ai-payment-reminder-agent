import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../config/app_config.dart';
import '../errors/app_exception.dart';

/// Shared HTTP & SSE client wired cleanly to PayPulse FastAPI endpoints.
class PayPulseApiClient {
  PayPulseApiClient({
    http.Client? httpClient,
    String? baseUrl,
    String apiKey = '',
  })  : _httpClient = httpClient ?? http.Client(),
        _baseUrl = AppConfig.normalizeBaseUrl(
          baseUrl ?? AppConfig.defaultBaseUrl,
        ),
        _apiKey = apiKey.trim();

  final http.Client _httpClient;
  String _baseUrl;
  String _apiKey;

  String get baseUrl => _baseUrl;
  String get apiKey => _apiKey;

  void configure({required String baseUrl, required String apiKey}) {
    _baseUrl = AppConfig.normalizeBaseUrl(baseUrl);
    _apiKey = apiKey.trim();
  }

  Uri buildUri(String path, [Map<String, String>? queryParameters]) {
    final normalizedPath = path.startsWith('/') ? path : '/$path';
    final uri = Uri.parse('$_baseUrl$normalizedPath');
    if (queryParameters == null || queryParameters.isEmpty) {
      return uri;
    }
    return uri.replace(queryParameters: queryParameters);
  }

  Map<String, String> _headers({
    bool jsonBody = false,
    bool acceptSse = false,
  }) {
    final headers = <String, String>{
      'Accept': acceptSse ? 'text/event-stream' : 'application/json',
    };
    if (jsonBody) {
      headers['Content-Type'] = 'application/json';
    }
    if (_apiKey.isNotEmpty) {
      headers['X-API-Key'] = _apiKey;
    }
    return headers;
  }

  Future<Map<String, dynamic>> getJson(
    String path, {
    Map<String, String>? queryParameters,
    Duration timeout = AppConfig.requestTimeout,
  }) async {
    try {
      final response = await _httpClient
          .get(
            buildUri(path, queryParameters),
            headers: _headers(),
          )
          .timeout(timeout);
      return _decodeJsonResponse(response);
    } on AppException {
      rethrow;
    } on TimeoutException {
      throw const AppException(
        'Backend timed out. Render free-tier services may take 30-50s to wake up.',
        kind: AppErrorKind.network,
      );
    } on SocketException catch (exc) {
      throw AppException(
        'Cannot reach backend server (${exc.message}).',
        kind: AppErrorKind.network,
      );
    } on http.ClientException catch (exc) {
      throw AppException(
        'Network error: ${exc.message}',
        kind: AppErrorKind.network,
      );
    }
  }

  Future<Map<String, dynamic>> postJson(
    String path, {
    Map<String, dynamic>? body,
    Duration timeout = AppConfig.requestTimeout,
  }) async {
    try {
      final response = await _httpClient
          .post(
            buildUri(path),
            headers: _headers(jsonBody: true),
            body: jsonEncode(body ?? const <String, dynamic>{}),
          )
          .timeout(timeout);
      return _decodeJsonResponse(response);
    } on AppException {
      rethrow;
    } on TimeoutException {
      throw const AppException(
        'Request timed out waiting for the backend.',
        kind: AppErrorKind.network,
      );
    } on SocketException catch (exc) {
      throw AppException(
        'Cannot reach backend server (${exc.message}).',
        kind: AppErrorKind.network,
      );
    } on http.ClientException catch (exc) {
      throw AppException(
        'Network error: ${exc.message}',
        kind: AppErrorKind.network,
      );
    }
  }

  /// Open a Server-Sent Events POST stream and emit decoded JSON payloads.
  Stream<Map<String, dynamic>> postSseJsonStream(
    String path, {
    required Map<String, dynamic> body,
    Duration timeout = AppConfig.sseTimeout,
  }) async* {
    final request = http.Request('POST', buildUri(path))
      ..headers.addAll(_headers(jsonBody: true, acceptSse: true))
      ..body = jsonEncode(body);

    late final http.StreamedResponse streamedResponse;
    try {
      streamedResponse = await _httpClient.send(request).timeout(timeout);
    } on TimeoutException {
      throw const AppException(
        'Streaming connection timed out.',
        kind: AppErrorKind.network,
      );
    } on SocketException catch (exc) {
      throw AppException(
        'Cannot reach backend stream (${exc.message}).',
        kind: AppErrorKind.network,
      );
    } on http.ClientException catch (exc) {
      throw AppException(
        'Stream error: ${exc.message}',
        kind: AppErrorKind.network,
      );
    }

    if (streamedResponse.statusCode >= 400) {
      final errorBody = await streamedResponse.stream.bytesToString();
      throw _buildHttpException(streamedResponse.statusCode, errorBody);
    }

    final chunkLines = streamedResponse.stream
        .transform(utf8.decoder)
        .transform(const LineSplitter());

    final dataBuffer = <String>[];
    await for (final rawLine in chunkLines) {
      final line = rawLine.trimRight();
      if (line.isEmpty) {
        if (dataBuffer.isNotEmpty) {
          final payload = dataBuffer.join('\n').trim();
          dataBuffer.clear();
          if (payload.isNotEmpty && payload != '[DONE]') {
            final parsed = _tryDecodeObject(payload);
            if (parsed != null) {
              yield parsed;
            }
          }
        }
        continue;
      }
      if (line.startsWith('data:')) {
        dataBuffer.add(line.substring(5).trimLeft());
      }
    }

    if (dataBuffer.isNotEmpty) {
      final payload = dataBuffer.join('\n').trim();
      if (payload.isNotEmpty && payload != '[DONE]') {
        final parsed = _tryDecodeObject(payload);
        if (parsed != null) {
          yield parsed;
        }
      }
    }
  }

  Map<String, dynamic> _decodeJsonResponse(http.Response response) {
    if (response.statusCode >= 400) {
      throw _buildHttpException(response.statusCode, response.body);
    }
    if (response.body.trim().isEmpty) {
      return <String, dynamic>{};
    }
    final decoded = jsonDecode(response.body);
    if (decoded is Map<String, dynamic>) {
      return decoded;
    }
    return <String, dynamic>{'data': decoded};
  }

  AppException _buildHttpException(int statusCode, String body) {
    var detail = 'Request failed with HTTP $statusCode.';
    try {
      final decoded = jsonDecode(body);
      if (decoded is Map<String, dynamic> && decoded['detail'] != null) {
        detail = decoded['detail'].toString();
      } else if (body.trim().isNotEmpty) {
        detail = body.trim();
      }
    } catch (_) {
      if (body.trim().isNotEmpty) {
        detail = body.trim();
      }
    }

    final kind = switch (statusCode) {
      401 => AppErrorKind.unauthorized,
      400 || 404 || 422 => AppErrorKind.validation,
      429 => AppErrorKind.rateLimited,
      502 => AppErrorKind.badGateway,
      _ => AppErrorKind.server,
    };

    return AppException(detail, statusCode: statusCode, kind: kind);
  }

  Map<String, dynamic>? _tryDecodeObject(String raw) {
    try {
      final decoded = jsonDecode(raw);
      return decoded is Map<String, dynamic> ? decoded : null;
    } catch (_) {
      return null;
    }
  }
}
