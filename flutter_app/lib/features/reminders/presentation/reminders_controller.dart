import 'package:flutter/foundation.dart';

import '../../../core/errors/app_exception.dart';
import '../data/reminders_repository.dart';
import '../domain/reminder_entities.dart';

/// Controller managing reminder history, explicit human approval, and dispatch.
class RemindersController extends ChangeNotifier {
  RemindersController({
    required this._repository,
    this._onUnauthorized,
  });

  final RemindersRepository _repository;
  final VoidCallback? _onUnauthorized;

  List<ReminderItem> _items = const [];
  String _statusFilter = 'all';
  bool _loading = false;
  bool _submittingApproval = false;
  bool _dispatching = false;
  String? _error;

  List<ReminderItem> get items => _items;
  String get statusFilter => _statusFilter;
  bool get loading => _loading;
  bool get submittingApproval => _submittingApproval;
  bool get dispatching => _dispatching;
  String? get error => _error;

  int get approvedCount =>
      _items.where((r) => r.status.toLowerCase() == 'approved').length;

  Future<void> load({bool silent = false}) async {
    if (!silent) {
      _loading = true;
      _error = null;
      notifyListeners();
    }
    try {
      _items = await _repository.fetchReminders(
        status: _statusFilter,
        includeMessage: true,
      );
      _error = null;
    } on AppException catch (exc) {
      if (exc.isUnauthorized) _onUnauthorized?.call();
      _error = exc.message;
    } finally {
      _loading = false;
      notifyListeners();
    }
  }

  Future<void> setStatusFilter(String status) async {
    if (_statusFilter == status) return;
    _statusFilter = status;
    notifyListeners();
    await load();
  }

  Future<({ApprovalResponse? result, String? error})> submitApproval({
    required int reminderId,
    required String decision,
    required bool reviewerConfirmed,
    bool allowRetryFailed = false,
  }) async {
    _submittingApproval = true;
    notifyListeners();
    try {
      final res = await _repository.submitApproval(
        reminderId: reminderId,
        decision: decision,
        reviewerConfirmed: reviewerConfirmed,
        allowRetryFailed: allowRetryFailed,
      );
      await load(silent: true);
      return (result: res, error: null);
    } on AppException catch (exc) {
      if (exc.isUnauthorized) _onUnauthorized?.call();
      return (result: null, error: exc.message);
    } finally {
      _submittingApproval = false;
      notifyListeners();
    }
  }

  Future<({DispatchSummary? result, String? error})> dispatch({
    bool dryRun = true,
    int? reminderId,
    String? templateName,
    String languageCode = 'en_US',
  }) async {
    _dispatching = true;
    notifyListeners();
    try {
      final summary = await _repository.sendReminders(
        dryRun: dryRun,
        reminderId: reminderId,
        templateName: templateName,
        languageCode: languageCode,
      );
      await load(silent: true);
      return (result: summary, error: null);
    } on AppException catch (exc) {
      if (exc.isUnauthorized) _onUnauthorized?.call();
      return (result: null, error: exc.message);
    } finally {
      _dispatching = false;
      notifyListeners();
    }
  }
}
