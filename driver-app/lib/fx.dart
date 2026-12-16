import 'dart:io' show Platform;
import 'dart:math' as math;

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:material_ui/material_ui.dart';

import 'theme.dart';

/// Motion is off in widget tests (endless animations never settle) and when the phone asks for less motion.
bool motionAllowed(BuildContext context) {
  final inTest = !kIsWeb && Platform.environment.containsKey('FLUTTER_TEST');
  return !inTest && !MediaQuery.of(context).disableAnimations;
}

/// The app's one illustration, same as the admin dashboard: a street at collection time.
/// A yellow truck drives past and each bin empties as it passes, then refills.
/// [tilt] (-1..1) shifts the skyline layers by different amounts, which gives the 3D depth.
class CityScene extends StatefulWidget {
  const CityScene({super.key, this.tilt = Offset.zero});
  final Offset tilt;

  @override
  State<CityScene> createState() => _CitySceneState();
}

class _CitySceneState extends State<CityScene> with SingleTickerProviderStateMixin {
  late final _c = AnimationController(vsync: this, duration: const Duration(seconds: 12));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (motionAllowed(context)) {
      if (!_c.isAnimating) _c.repeat();
    } else {
      _c.value = 0.42; // a still frame with the truck in view
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: 'Illustration: a collection truck emptying dustbins along a street',
      child: RepaintBoundary(
        child: AnimatedBuilder(
          animation: _c,
          builder: (_, _) => CustomPaint(painter: _StreetPainter(_c.value, widget.tilt), size: Size.infinite),
        ),
      ),
    );
  }
}

class _StreetPainter extends CustomPainter {
  _StreetPainter(this.t, this.tilt);
  final double t;
  final Offset tilt;

  static const w = 800.0, h = 360.0, kerb = 276.0;
  static const far = [
    [0, 70, 150], [64, 54, 196], [112, 80, 128], [186, 46, 214], [226, 92, 160], [312, 60, 232], [366, 84, 140],
    [444, 52, 186], [490, 96, 150], [580, 58, 222], [632, 80, 168], [706, 52, 204], [752, 60, 136],
  ];
  static const near = [
    [-10, 96, 96], [80, 70, 132], [146, 110, 84], [250, 64, 118], [308, 120, 92], [422, 72, 140], [488, 104, 100],
    [586, 66, 124], [646, 92, 88], [732, 84, 116],
  ];
  static const bins = [150.0, 330.0, 510.0, 690.0];

  @override
  void paint(Canvas canvas, Size size) {
    // cover the box like CSS "slice", anchored to the bottom so the road is always visible
    final s = math.max(size.width / w, size.height / h);
    canvas.save();
    canvas.clipRect(Offset.zero & size);
    canvas.translate((size.width - w * s) / 2, size.height - h * s);
    canvas.scale(s);

    final p = Paint();
    p.shader = const LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter,
        colors: [AppColors.night, AppColors.night2]).createShader(const Rect.fromLTWH(0, 0, w, h));
    canvas.drawRect(const Rect.fromLTWH(-40, 0, w + 80, h), p);
    p.shader = null;

    void layer(double depth, void Function() draw) {
      canvas.save();
      canvas.translate(-tilt.dx * depth, -tilt.dy * depth * 0.6);
      draw();
      canvas.restore();
    }

    layer(4, () {
      canvas.drawCircle(const Offset(652, 92), 46, p..color = const Color(0x1AFEF9C3));
      canvas.drawCircle(const Offset(652, 92), 30, p..color = const Color(0x1FFEF9C3));
    });
    layer(10, () {
      for (var i = 0; i < far.length; i++) {
        final b = far[i];
        final x = b[0].toDouble(), bw = b[1].toDouble(), bh = b[2].toDouble();
        canvas.drawRect(Rect.fromLTWH(x, kerb - bh, bw, bh), p..color = const Color(0xFF11214A));
        for (var r = 0; r < ((bh - 20) / 22).floor(); r++) {
          for (var c = 0; c < ((bw - 10) / 14).floor(); c++) {
            if ((r * 7 + c * 3 + i * 5) % 5 == 0) {
              canvas.drawRect(Rect.fromLTWH(x + 8 + c * 14, kerb - bh + 14 + r * 22, 5, 7), p..color = const Color(0x40FDE68A));
            }
          }
        }
      }
    });
    layer(22, () {
      for (final b in near) {
        canvas.drawRect(Rect.fromLTWH(b[0].toDouble(), kerb - b[2], b[1].toDouble(), b[2].toDouble()), p..color = const Color(0xFF172B5C));
      }
    });

    canvas.drawRect(const Rect.fromLTWH(-40, kerb, w + 80, 12), p..color = const Color(0xFF1E3A72));
    canvas.drawRect(const Rect.fromLTWH(-40, kerb + 12, w + 80, h - kerb - 12), p..color = const Color(0xFF081127));
    for (var x = -20.0; x < w + 40; x += 46) {
      canvas.drawRect(Rect.fromLTWH(x, 328.5, 26, 3), p..color = const Color(0xFF2B4A8A));
    }

    // bins: each starts its cycle at the moment the truck reaches it
    for (final bx in bins) {
      final reach = (bx - 70 + 200) / (w + 220);
      final phase = (t - reach) % 1.0;
      final level = phase < 0.97 ? 0.05 + 0.9 * (phase / 0.97) : 0.95 - 0.9 * ((phase - 0.97) / 0.03);
      final color = phase < 0.55
          ? Color.lerp(const Color(0xFF38BDF8), const Color(0xFFF59E0B), phase / 0.55)!
          : Color.lerp(const Color(0xFFF59E0B), const Color(0xFFEF4444), ((phase - 0.55) / 0.25).clamp(0, 1))!;
      final body = Path()
        ..moveTo(bx - 17, kerb + 4 - 46)
        ..lineTo(bx + 17, kerb + 4 - 46)
        ..lineTo(bx + 14, kerb + 4)
        ..lineTo(bx - 14, kerb + 4)
        ..close();
      canvas.drawPath(body, p..color = const Color(0xFF0F1F45));
      canvas.save();
      canvas.clipPath(body);
      canvas.drawRect(Rect.fromLTWH(bx - 18, kerb + 4 - 46 * level, 36, 46 * level), p..color = color);
      canvas.restore();
      canvas.drawPath(body, Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.5
        ..color = const Color(0x59BFDBFE));
      canvas.drawRRect(RRect.fromLTRBR(bx - 20, kerb + 4 - 51, bx + 20, kerb + 4 - 46, const Radius.circular(1.5)),
          p..color = const Color(0x8CBFDBFE));
    }

    // truck, drawn facing right with its rear bumper at x
    final tx = -200 + (w + 220) * t;
    canvas.save();
    canvas.translate(tx, 286);
    canvas.drawRRect(RRect.fromLTRBR(0, 0, 98, 40, const Radius.circular(4)), p..color = AppColors.sun);
    canvas.drawRect(const Rect.fromLTWH(0, 22, 98, 6), p..color = AppColors.brand);
    final cab = Path()..moveTo(100, 8)..lineTo(122, 8)..lineTo(138, 24)..lineTo(138, 40)..lineTo(100, 40)..close();
    canvas.drawPath(cab, p..color = const Color(0xFFF8FAFC));
    final glass = Path()..moveTo(106, 12)..lineTo(120, 12)..lineTo(131, 23)..lineTo(106, 23)..close();
    canvas.drawPath(glass, p..color = AppColors.night2);
    canvas.drawRRect(RRect.fromLTRBR(0, 38, 140, 44, const Radius.circular(2)), p..color = const Color(0xFF94A3B8));
    for (final cx in [24.0, 112.0]) {
      canvas.drawCircle(Offset(cx, 46), 11, p..color = const Color(0xFF0F172A));
      canvas.drawCircle(Offset(cx, 46), 4.5, p..color = const Color(0xFF94A3B8));
      canvas.save();
      canvas.translate(cx, 46);
      canvas.rotate(t * 2 * math.pi * 17);
      canvas.drawRect(const Rect.fromLTWH(-1, -9, 2, 18), p..color = const Color(0xFF475569));
      canvas.restore();
    }
    canvas.restore();
    canvas.restore();
  }

  @override
  bool shouldRepaint(_StreetPainter old) => old.t != t || old.tilt != tilt;
}

/// Turns its child in 3D as you drag across it and springs back flat when you let go.
/// The current tilt is passed to [builder] so layers inside can move with it (parallax).
class Tilt3D extends StatefulWidget {
  const Tilt3D({super.key, required this.builder, this.maxAngle = 0.16});
  final Widget Function(BuildContext context, Offset tilt) builder;
  final double maxAngle; // radians

  @override
  State<Tilt3D> createState() => _Tilt3DState();
}

class _Tilt3DState extends State<Tilt3D> with SingleTickerProviderStateMixin {
  Offset _tilt = Offset.zero;
  late final _spring = AnimationController(vsync: this, duration: const Duration(milliseconds: 650));
  Animation<Offset>? _back;

  @override
  void initState() {
    super.initState();
    _spring.addListener(() => setState(() => _tilt = _back!.value));
  }

  @override
  void dispose() {
    _spring.dispose();
    super.dispose();
  }

  void _update(Offset local, Size size) {
    _spring.stop();
    final dx = ((local.dx / size.width) - 0.5) * 2;
    final dy = ((local.dy / size.height) - 0.5) * 2;
    setState(() => _tilt = Offset(dx.clamp(-1, 1), dy.clamp(-1, 1)));
  }

  void _release() {
    _back = Tween(begin: _tilt, end: Offset.zero).animate(CurvedAnimation(parent: _spring, curve: Curves.elasticOut));
    _spring.forward(from: 0);
  }

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (context, box) {
      final size = Size(box.maxWidth, box.maxHeight.isFinite ? box.maxHeight : 200);
      return GestureDetector(
        onPanStart: (d) => _update(d.localPosition, size),
        onPanUpdate: (d) => _update(d.localPosition, size),
        onPanEnd: (_) => _release(),
        onPanCancel: _release,
        child: Transform(
          alignment: Alignment.center,
          transform: Matrix4.identity()
            ..setEntry(3, 2, 0.0012) // perspective
            ..rotateX(-_tilt.dy * widget.maxAngle)
            ..rotateY(_tilt.dx * widget.maxAngle),
          child: widget.builder(context, _tilt),
        ),
      );
    });
  }
}

/// Fades and slides a child up once, after [delay]. Used for one staggered entrance per screen.
class Reveal extends StatelessWidget {
  const Reveal({super.key, required this.child, this.delay = Duration.zero, this.offset = 24});
  final Widget child;
  final Duration delay;
  final double offset;

  @override
  Widget build(BuildContext context) {
    if (!motionAllowed(context)) return child;
    final total = delay + const Duration(milliseconds: 520);
    final start = delay.inMilliseconds / total.inMilliseconds;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: total,
      curve: Interval(start, 1, curve: Curves.easeOutCubic),
      builder: (_, v, c) => Opacity(opacity: v, child: Transform.translate(offset: Offset(0, (1 - v) * offset), child: c)),
      child: child,
    );
  }
}
