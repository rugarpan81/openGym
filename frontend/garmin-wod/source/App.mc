// The clock of a WOD on the wrist. The phone sends every step once (src/lib/wod/wrist.ts) and the watch goes on alone;
// it hears again only of a pause, a step left early or the end.
import Toybox.Application;
import Toybox.Attention;
import Toybox.Communications;
import Toybox.Graphics;
import Toybox.Application.Storage;
import Toybox.Lang;
import Toybox.Math;
import Toybox.Time;
import Toybox.Timer;
import Toybox.WatchUi;

class WodApp extends Application.AppBase {
    private var _timer = null;
    //! What the phone said last (wrist.ts Wrist), or null with nothing to show.
    var clock = null;
    private var _last = -1;
    private var _nudged = false;

    function initialize() {
        AppBase.initialize();
    }

    function onStart(state) {
        // Left by mistake in the middle of a WOD, it comes back where the clock is.
        take(Storage.getValue("clock"));
        Communications.registerForPhoneAppMessages(method(:onPhone));
        _timer = new Timer.Timer();
        _timer.start(method(:onTick), 1000, true);
    }

    function onStop(state) {
        _timer.stop();
    }

    function getInitialView() {
        return [new ClockView(self), new WatchUi.BehaviorDelegate()];
    }

    function onPhone(msg as Communications.PhoneAppMessage) as Void {
        var d = msg.data;
        if (!(d instanceof Lang.Dictionary)) {
            return;
        }
        take(d);
        if (clock != null && d["done"] == null) {
            Storage.setValue("clock", d);
        } else {
            Storage.deleteValue("clock");
        }
        if (clock != null) {
            buzz([[100, 300]]);
        }
        WatchUi.requestUpdate();
    }

    //! Takes what the phone said, if it is a clock and not one that ended before it got here.
    private function take(d) {
        clock = null;
        if (d == null) {
            return;
        }
        if (d["done"] != null) {
            clock = d;
            return;
        }
        if (d["from"] == null || d["s"] == null || d["k"] == null || d["n"] == null || d["names"] == null) {
            return;
        }
        clock = d;
        var at = now();
        _last = at[:i];
        _nudged = at[:left] != null && at[:left] <= 10;
        if (_last >= d["s"].size()) {
            clock = null;
        }
    }

    //! Where the clock is: the step (as many as there are, once over), what is left of it (null without an end) and what is gone.
    function now() {
        var t = clock["paused"] != null ? (clock["paused"].toLong() / 1000).toNumber() : Time.now().value();
        var gone = t - (clock["from"].toLong() / 1000).toNumber();
        var s = clock["s"];
        for (var i = 0; i < s.size(); i += 1) {
            if (s[i] == 0 || gone < s[i]) {
                return { :i => i, :left => s[i] == 0 ? null : s[i] - gone, :gone => gone };
            }
            gone -= s[i];
        }
        return { :i => s.size(), :left => 0, :gone => 0 };
    }

    function onTick() as Void {
        if (clock == null || clock["done"] != null || clock["paused"] != null) {
            return;
        }
        var at = now();
        var s = clock["s"];
        if (at[:i] != _last) {
            _last = at[:i];
            _nudged = false;
            if (_last >= s.size()) {
                buzz([[100, 400], [0, 200], [100, 400], [0, 200], [100, 400]]);
            } else if (clock["k"][_last] == WORK) {
                buzz([[100, 500]]);
            } else {
                buzz([[100, 150], [0, 150], [100, 150]]);
            }
        } else if (_last < s.size() && s[_last] > 60 && at[:left] <= 10 && !_nudged) {
            // In steps of a minute or less the change itself is warning enough.
            _nudged = true;
            buzz([[50, 150]]);
        }
        WatchUi.requestUpdate();
    }

    private function buzz(pattern) {
        if (!(Attention has :vibrate)) {
            return;
        }
        var v = [];
        for (var i = 0; i < pattern.size(); i += 1) {
            v.add(new Attention.VibeProfile(pattern[i][0], pattern[i][1]));
        }
        Attention.vibrate(v);
    }
}

//! The kinds of step (wrist.ts). REST is between turns; RESTS, a turn of its own.
const PREP = 0;
const WORK = 1;
const REST = 2;
const RESTS = 3;

class ClockView extends WatchUi.View {
    private var _app;

    function initialize(app) {
        View.initialize();
        _app = app;
    }

    function onUpdate(dc) {
        var h = dc.getHeight();
        var c = _app.clock;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        if (c == null) {
            line(dc, h / 2, Graphics.FONT_SMALL, WatchUi.loadResource(Rez.Strings.waiting));
            return;
        }
        if (c["done"] != null) {
            line(dc, h * 0.24, Graphics.FONT_MEDIUM, WatchUi.loadResource(Rez.Strings.done));
            line(dc, h / 2, Graphics.FONT_NUMBER_THAI_HOT, mmss(c["done"]));
            return;
        }
        var at = _app.now();
        var i = at[:i];
        var k = c["k"];
        if (i >= k.size()) {
            line(dc, h / 2, Graphics.FONT_LARGE, WatchUi.loadResource(Rez.Strings.over));
            return;
        }
        var work = k[i] == WORK;
        var up = work && c["up"] == true;
        var left = at[:left];
        var color = work ? Graphics.COLOR_GREEN : k[i] == PREP ? Graphics.COLOR_ORANGE : Graphics.COLOR_BLUE;
        if (left != null) {
            ring(dc, color, left.toFloat() / c["s"][i]);
        }
        // Which turn of how many, when there are more than one.
        var turn = 0;
        var all = 0;
        for (var j = 0; j < k.size(); j += 1) {
            if (k[j] == WORK || k[j] == RESTS) {
                all += 1;
                if (j <= i) {
                    turn += 1;
                }
            }
        }
        if (all > 1 && turn > 0) {
            line(dc, h * 0.14, Graphics.FONT_XTINY, turn + "/" + all);
        }
        var name = c["names"][c["n"][i]];
        var word = work ? (name.length() > 0 ? name : c["title"]) : WatchUi.loadResource(k[i] == PREP ? Rez.Strings.ready : Rez.Strings.rest);
        dc.setColor(color, Graphics.COLOR_TRANSPARENT);
        line(dc, h * 0.28, Graphics.FONT_SMALL, c["paused"] != null ? WatchUi.loadResource(Rez.Strings.paused) : word);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        line(dc, h / 2, Graphics.FONT_NUMBER_THAI_HOT, mmss(up ? at[:gone] : left));
        if (up && left != null) {
            line(dc, h * 0.74, Graphics.FONT_TINY, Lang.format(WatchUi.loadResource(Rez.Strings.left), [mmss(left)]));
        } else if (!up && i + 1 < k.size()) {
            var next = k[i + 1] == WORK ? c["names"][c["n"][i + 1]] : WatchUi.loadResource(Rez.Strings.rest);
            if (next.length() > 0 && !next.equals(name)) {
                line(dc, h * 0.72, Graphics.FONT_XTINY, WatchUi.loadResource(Rez.Strings.next));
                line(dc, h * 0.83, Graphics.FONT_TINY, next);
            }
        }
    }

    private function mmss(sec) {
        return (sec / 60) + ":" + (sec % 60).format("%02d");
    }

    //! A centred line, cut to what the round screen has room for at that height.
    private function line(dc, y, font, text) {
        var r = dc.getWidth() / 2;
        var d = y - r;
        d = d < 0 ? -d : d;
        var room = 2 * Math.sqrt(r * r - d * d) - 36;
        var s = text;
        while (text.find("\n") == null && s.length() > 1 && dc.getTextWidthInPixels(s, font) > room) {
            s = s.substring(0, s.length() - 1);
        }
        dc.drawText(r, y, font, s, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    //! What is left of the step, round the edge, from the top.
    private function ring(dc, color, part) {
        var r = dc.getWidth() / 2;
        var deg = (360 * part).toNumber();
        if (deg < 1) {
            return;
        }
        dc.setColor(color, Graphics.COLOR_BLACK);
        dc.setPenWidth(8);
        if (deg >= 360) {
            dc.drawCircle(r, r, r - 5);
        } else {
            dc.drawArc(r, r, r - 5, Graphics.ARC_CLOCKWISE, 90, (450 - deg) % 360);
        }
        dc.setPenWidth(1);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
    }
}
