import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../../core/errors/app_exception.dart';
import '../data/customers_repository.dart';
import '../domain/customer_entities.dart';

/// Controller managing debounced customer search and ledger modal loading.
class CustomersController extends ChangeNotifier {
  CustomersController({
    required this._repository,
    this._onUnauthorized,
  });

  final CustomersRepository _repository;
  final VoidCallback? _onUnauthorized;

  List<CustomerRecord> _customers = const [];
  String _query = '';
  bool _loading = false;
  String? _error;
  Timer? _debounce;

  CustomerLedger? _selectedLedger;
  bool _loadingLedger = false;
  String? _ledgerError;

  List<CustomerRecord> get customers => _customers;
  String get query => _query;
  bool get loading => _loading;
  String? get error => _error;
  CustomerLedger? get selectedLedger => _selectedLedger;
  bool get loadingLedger => _loadingLedger;
  String? get ledgerError => _ledgerError;

  Future<void> load({bool silent = false}) async {
    if (!silent) {
      _loading = true;
      _error = null;
      notifyListeners();
    }
    try {
      _customers = await _repository.searchCustomers(query: _query);
      _error = null;
    } on AppException catch (exc) {
      if (exc.isUnauthorized) _onUnauthorized?.call();
      _error = exc.message;
    } finally {
      _loading = false;
      notifyListeners();
    }
  }

  void updateSearch(String value) {
    _query = value;
    notifyListeners();
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 280), () {
      load();
    });
  }

  Future<void> openLedger(String customerId) async {
    _loadingLedger = true;
    _ledgerError = null;
    _selectedLedger = null;
    notifyListeners();
    try {
      _selectedLedger = await _repository.fetchCustomerLedger(customerId);
    } on AppException catch (exc) {
      if (exc.isUnauthorized) _onUnauthorized?.call();
      _ledgerError = exc.message;
    } finally {
      _loadingLedger = false;
      notifyListeners();
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }
}
