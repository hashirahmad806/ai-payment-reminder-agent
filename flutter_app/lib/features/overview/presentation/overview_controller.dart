import 'package:flutter/foundation.dart';

import '../../../core/errors/app_exception.dart';
import '../data/overview_repository.dart';
import '../domain/summary_report.dart';

/// Controller managing Overview metrics and portfolio refresh state.
class OverviewController extends ChangeNotifier {
  OverviewController({
    required this._repository,
    this._onUnauthorized,
  });

  final OverviewRepository _repository;
  final VoidCallback? _onUnauthorized;

  SummaryReport? _summary;
  bool _loading = false;
  String? _error;

  SummaryReport? get summary => _summary;
  bool get loading => _loading;
  String? get error => _error;

  Future<void> load({bool silent = false}) async {
    if (!silent) {
      _loading = true;
      _error = null;
      notifyListeners();
    }
    try {
      _summary = await _repository.fetchSummary();
      _error = null;
    } on AppException catch (exc) {
      if (exc.isUnauthorized) {
        _onUnauthorized?.call();
      }
      _error = exc.message;
    } finally {
      _loading = false;
      notifyListeners();
    }
  }
}
