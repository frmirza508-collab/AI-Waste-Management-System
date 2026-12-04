import 'dart:convert';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

/// Backend address. Change it at build time, e.g.
///   flutter run --dart-define=API_URL=http://192.168.1.10:8000
/// Default: localhost for the web build, 10.0.2.2 (the PC as seen from the Android emulator) on Android.
const String _apiUrlFromBuild = String.fromEnvironment('API_URL');
final String apiUrl = _apiUrlFromBuild.isNotEmpty
    ? _apiUrlFromBuild
    : (kIsWeb ? 'http://localhost:8000' : 'http://10.0.2.2:8000');

class ApiException implements Exception {
  ApiException(this.message, [this.statusCode]);
  final String message;
  final int? statusCode;

  @override
  String toString() => message;
}

/// Very small REST client: keeps the JWT in shared_preferences and turns FastAPI errors into messages.
class Api {
  Api._();
  static final Api instance = Api._();

  static const _tokenKey = 'driver_token';
  String? _token;

  /// Called when the backend says the token is no longer valid (expired, logged out, suspended).
  void Function()? onUnauthorized;

  bool get isLoggedIn => _token != null;

  Future<void> loadToken() async {
    final prefs = await SharedPreferences.getInstance();
    _token = prefs.getString(_tokenKey);
  }

  Future<void> _saveToken(String? token) async {
    _token = token;
    final prefs = await SharedPreferences.getInstance();
    if (token == null) {
      await prefs.remove(_tokenKey);
    } else {
      await prefs.setString(_tokenKey, token);
    }
  }

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        if (_token != null) 'Authorization': 'Bearer $_token',
      };

  Future<dynamic> get(String path) => _send('GET', path);
  Future<dynamic> post(String path, [Object? body]) => _send('POST', path, body);
  Future<dynamic> put(String path, Object body) => _send('PUT', path, body);
  Future<dynamic> patch(String path, Object body) => _send('PATCH', path, body);

  Future<dynamic> _send(String method, String path, [Object? body]) async {
    final uri = Uri.parse('$apiUrl$path');
    final request = http.Request(method, uri)..headers.addAll(_headers);
    if (body != null) request.body = jsonEncode(body);
    late http.Response res;
    try {
      res = await http.Response.fromStream(await request.send()).timeout(const Duration(seconds: 20));
    } catch (_) {
      throw ApiException('Cannot reach the server at $apiUrl. Check your internet and that the backend is running.');
    }
    final data = res.body.isEmpty ? null : jsonDecode(utf8.decode(res.bodyBytes));
    if (res.statusCode >= 200 && res.statusCode < 300) return data;

    if (res.statusCode == 401 && _token != null && !path.startsWith('/auth/login')) {
      await _saveToken(null);
      onUnauthorized?.call();
    }
    throw ApiException(_errorText(data) ?? 'Request failed (${res.statusCode})', res.statusCode);
  }

  /// FastAPI sends {"detail": "text"} or {"detail": [{"msg": "..."}]} for validation errors.
  String? _errorText(dynamic data) {
    if (data is Map && data['detail'] is String) return data['detail'] as String;
    if (data is Map && data['detail'] is List && (data['detail'] as List).isNotEmpty) {
      final first = (data['detail'] as List).first;
      if (first is Map && first['msg'] != null) return first['msg'].toString();
    }
    return null;
  }

  // ---------- auth ----------
  Future<void> login(String email, String password) async {
    final data = await post('/auth/login', {'email': email, 'password': password, 'interface': 'driver'});
    await _saveToken(data['access_token'] as String);
  }

  Future<void> logout() async {
    try {
      await post('/auth/logout');
    } catch (_) {
      // token may already be invalid; log out locally anyway
    }
    await _saveToken(null);
  }
}
