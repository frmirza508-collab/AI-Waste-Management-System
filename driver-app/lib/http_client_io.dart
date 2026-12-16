import 'dart:io';

import 'package:http/http.dart' as http;
import 'package:http/io_client.dart';

/// Phones: give up on connecting after 10 s (wrong address), but let a slow reply take longer (sleeping server).
http.Client makeHttpClient() => IOClient(HttpClient()..connectionTimeout = const Duration(seconds: 10));
