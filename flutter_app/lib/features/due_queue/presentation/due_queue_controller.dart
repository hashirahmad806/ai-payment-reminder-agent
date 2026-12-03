import 'package:flutter/foundation.dart';

import '../../../core/errors/app_exception.dart';
import '../data/due_queue_repository.dart';
import '../domain/due_payment.dart';

/// Controller managing classified due payments and batch draft creation.
class DueQueueController extends ChangeNotifier {
  DueQueueController({
    required this._repository,
    this._onUnauthorized,
  });

  final DueQueueRepository _repository;
  final VoidCallback? _onUnauthorized;

  List<DuePaymentItem> _items = const [];
  String _filter = 'all';
  int _upcomingDays = 3;
  bool _loading = false;
  bool _creatingDrafts = false;
  String? _error;

  List<DuePaymentItem> get items => _items;
  String get filter => _filter;
  int get upcomingDays => _upcomingDays;
  bool get loading => _loading;
  bool get creatingDrafts => _creatingDrafts;
  String? get error => _error;

  Future<void> load({bool silent = false}) async {
    if (!silent) {
      _loading = true;
      _error = null;
      notifyListeners();
    }
    try {
      _items = await _repository.fetchDuePayments(
        reminderType: _filter,
        upcomingDays: _upcomingDays,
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

  Future<void> setFilter(String nextFilter) async {
    if (_filter == nextFilter) return;
    _filter = nextFilter;
    notifyListeners();
    await load();
  }

  Future<void> setUpcomingDays(int days) async {
    final clamped = days.clamp(0, 90);
    if (_upcomingDays == clamped) return;
    _upcomingDays = clamped;
    notifyListeners();
    await load();
  }

  Future<DraftCreationResult?> generateDrafts() async {
    _creatingDrafts = true;
    _error = null;
    notifyListeners();
    try {
      final result = await _repository.createDrafts(upcomingDays: _upcomingDays);
      return result;
    } on AppException catch (exc) {
      if (exc.isUnauthorized) _onUnauthorized?.call();
      _error = exc.message;
      return null;
    } finally {
      _creatingDrafts = false;
      notifyListeners();
    }
  }
}
