/// Categorized error types surfaced across repositories and controllers.
enum AppErrorKind {
  unauthorized,
  rateLimited,
  badGateway,
  validation,
  network,
  server,
}

/// Exception carrying HTTP status and backend detail strings safely.
class AppException implements Exception {
  const AppException(
    this.message, {
    this.statusCode,
    this.kind = AppErrorKind.server,
  });

  final String message;
  final int? statusCode;
  final AppErrorKind kind;

  bool get isUnauthorized => kind == AppErrorKind.unauthorized || statusCode == 401;

  @override
  String toString() => message;
}
