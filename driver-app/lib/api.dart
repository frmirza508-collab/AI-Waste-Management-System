import 'dart:convert';

import 'package:flutter/foundation.dart' show kIsWeb, kReleaseMode;
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import 'http_client_stub.dart' if (dart.library.io) 'http_client_io.dart';

/// Backend address, in this order:
///   1. set in the app (login screen > server settings), saved on the device
///   2. build time: flutter run --dart-define=API_URL=http://192.168.1.10:8000
///   3. found by itself: the address in server.json on GitHub (written by scripts/go_public.py whenever the
///      public link starts), so the app connects from any Wi-Fi without typing anything
///   4. fallback: the web build uses its own site + /api; release builds the Render address; debug builds
///      http://10.0.2.2:8000 (the PC as seen from the Android emulator) or localhost on the web
const String _apiUrlFromBuild = String.fromEnvironment('API_URL');
const String onlineApiUrl = 'https://ztwm-fyp-api.onrender.com'; // render.yaml
const String serverInfoUrl =
    'https://raw.githubusercontent.com/frmirza508-collab/AI-Waste-Management-System/main/server.json';
const String serverInfoApi =
    'https://api.github.com/repos/frmirza508-collab/AI-Waste-Management-System/contents/server.json?ref=main';

/// The web app is served next to the API (the public link from this PC), except the copy on GitHub Pages,
/// which keeps one fixed address for iPhones and looks the API up in server.json like the phone apps.
bool get _webNextToApi => kIsWeb && kReleaseMode && !Uri.base.host.endsWith('github.io');

String get _staticDefaultUrl {
  if (_apiUrlFromBuild.isNotEmpty) return _apiUrlFromBuild;
  if (_webNextToApi) return '${Uri.base.origin}/api';
  if (kReleaseMode) return onlineApiUrl;
  return kIsWeb ? 'http://localhost:8000' : 'http://10.0.2.2:8000';
}

/// The address used when nothing was typed in the app.
String get defaultApiUrl => Api.instance._foundUrl ?? _staticDefaultUrl;

/// The address in use right now.
String get apiUrl => Api.instance.baseUrl;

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
  static const _urlKey = 'api_url';
  static const _foundKey = 'api_url_found';
  String? _token;
  String? _customUrl;
  String? _foundUrl;

  /// Reads server.json on GitHub. Returns true when it gave a different address than before.
  Future<bool> findServer() async {
    if (_apiUrlFromBuild.isNotEmpty || _webNextToApi) return false;
    try {
      final t = DateTime.now().millisecondsSinceEpoch;
      // the GitHub API has a new link at once (60 lookups an hour per network); raw.githubusercontent.com
      // can hand out the old copy for up to 5 minutes, so it is only the fallback
      var res = await http.get(Uri.parse('$serverInfoApi&t=$t'),
          headers: {'Accept': 'application/vnd.github.raw'}).timeout(const Duration(seconds: 6));
      if (res.statusCode != 200) {
        res = await http.get(Uri.parse('$serverInfoUrl?t=$t')).timeout(const Duration(seconds: 6));
      }
      if (res.statusCode != 200) return false;
      final url = (jsonDecode(res.body) as Map<String, dynamic>)['api'] as String?;
      final clean = url?.trim().replaceAll(RegExp(r'/+$'), '');
      if (clean == null || clean.isEmpty || clean == _foundUrl) return false;
      _foundUrl = clean;
      await (await SharedPreferences.getInstance()).setString(_foundKey, clean);
      return true;
    } catch (_) {
      return false; // offline or GitHub unreachable: keep the last address
    }
  }

  String get baseUrl => _customUrl ?? defaultApiUrl;
  bool get usesCustomUrl => _customUrl != null;

  /// Save a different server address (null or empty = back to the default).
  Future<void> setBaseUrl(String? url) async {
    final prefs = await SharedPreferences.getInstance();
    final clean = url?.trim().replaceAll(RegExp(r'/+$'), '');
    if (clean == null || clean.isEmpty || clean == defaultApiUrl) {
      _customUrl = null;
      await prefs.remove(_urlKey);
    } else {
      _customUrl = clean;
      await prefs.setString(_urlKey, clean);
    }
  }

  /// Called when the backend says the token is no longer valid (expired, logged out, suspended).
  void Function()? onUnauthorized;

  bool get isLoggedIn => _token != null;

  Future<void> loadToken() async {
    final prefs = await SharedPreferences.getInstance();
    _token = prefs.getString(_tokenKey);
    _customUrl = prefs.getString(_urlKey);
    _foundUrl = prefs.getString(_foundKey);
    await findServer();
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

  final http.Client _client = makeHttpClient();

  Future<dynamic> _send(String method, String path, [Object? body, bool retried = false]) async {
    final uri = Uri.parse('$baseUrl$path');
    final request = http.Request(method, uri)..headers.addAll(_headers);
    if (body != null) request.body = jsonEncode(body);
    late http.Response res;
    try {
      // connecting gives up after 10 s (wrong address); the reply may take up to 60 s, because a free
      // online server (Render) sleeps when idle and needs ~50 s to wake up
      res = await (() async => http.Response.fromStream(await _client.send(request)))().timeout(const Duration(seconds: 60));
    } catch (_) {
      // the public link changes when the PC restarts it: look it up again and retry once
      if (!retried && !usesCustomUrl && await findServer()) return _send(method, path, body, true);
      throw ApiException(Uri.tryParse(baseUrl)?.host == '10.0.2.2'
          ? 'Cannot reach $baseUrl. That address only works in the Android emulator. On a phone, go to the sign-in '
              'screen, tap the server button (top right) and enter the server address, for example '
              'http://192.168.1.10:8000 (your PC\'s Wi-Fi IP, same Wi-Fi as the phone).'
          : 'Cannot reach the server at $baseUrl. Check the internet or Wi-Fi connection and the address under the '
              'server button on the sign-in screen. A PC server only works on the same Wi-Fi as the phone.');
    }
    // an old tunnel link answers 502/503/504 once the PC has a new one: look it up again and retry once
    final tunnelGone = res.statusCode == 502 || res.statusCode == 503 || res.statusCode == 504;
    if (tunnelGone && !retried && !usesCustomUrl && await findServer()) return _send(method, path, body, true);
    dynamic data;
    try {
      data = res.body.isEmpty ? null : jsonDecode(utf8.decode(res.bodyBytes));
    } on FormatException {
      data = null; // not JSON, e.g. an error page from the tunnel
    }
    if (res.statusCode >= 200 && res.statusCode < 300) return data;
    if (tunnelGone) {
      throw ApiException('The server is not answering right now (${res.statusCode}). The PC that runs it may be '
          'off, or its public link is changing. Try again in a minute.', res.statusCode);
    }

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

  /// Returns the backend message, and the reset token when the backend runs with DEV_RETURN_RESET_TOKEN=true
  /// (there is no email service in this project).
  Future<({String message, String? token})> forgotPassword(String email) async {
    final data = await post('/auth/forgot-password', {'email': email}) as Map<String, dynamic>;
    return (message: data['message'] as String, token: data['reset_token'] as String?);
  }

  Future<void> resetPassword(String token, String newPassword) =>
      post('/auth/reset-password', {'token': token, 'new_password': newPassword});

  Future<void> changePassword(String current, String next) =>
      post('/auth/change-password', {'current_password': current, 'new_password': next});

  Future<void> logout() async {
    try {
      await post('/auth/logout');
    } catch (_) {
      // token may already be invalid; log out locally anyway
    }
    await _saveToken(null);
  }
}
