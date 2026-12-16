import 'package:http/http.dart' as http;

/// Web build: the browser handles connection timeouts.
http.Client makeHttpClient() => http.Client();
