// The first try of the clock on the wrist: a countdown the phone sends (GarminLink.clock), and nothing else.
// The phone says when it ends, so a message that comes late is no second out, and the watch goes on alone.
import Toybox.Application;
import Toybox.Attention;
import Toybox.Communications;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Time;
import Toybox.Timer;
import Toybox.WatchUi;

class WodApp extends Application.AppBase {
    private var _timer = null;
    //! When it ends (seconds since 1970), or null before the phone has said so.
    var end = null;
    //! Seconds the message took: what this first try is for.
    var late = 0;
    private var _nudged = false;
    private var _over = false;

    function initialize() {
        AppBase.initialize();
    }

    function onStart(state) {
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

    //! { "end" => ms, "now" => ms } by the phone's clock, which is the one the watch is set by.
    function onPhone(msg as Communications.PhoneAppMessage) as Void {
        var d = msg.data;
        if (!(d instanceof Lang.Dictionary) || d["end"] == null || d["now"] == null) {
            return;
        }
        var now = Time.now().value();
        end = (d["end"].toLong() / 1000).toNumber();
        late = now - (d["now"].toLong() / 1000).toNumber();
        _nudged = end - now <= 10;
        _over = end <= now;
        if (!_over) {
            buzz([[100, 400]]);
        }
        WatchUi.requestUpdate();
    }

    function onTick() as Void {
        if (end == null) {
            return;
        }
        var left = end - Time.now().value();
        if (left <= 10 && !_nudged) {
            _nudged = true;
            buzz([[50, 150]]);
        }
        if (left <= 0 && !_over) {
            _over = true;
            buzz([[100, 400], [0, 200], [100, 400]]);
        }
        WatchUi.requestUpdate();
    }

    function buzz(pattern) {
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

class ClockView extends WatchUi.View {
    private var _app;

    function initialize(app) {
        View.initialize();
        _app = app;
    }

    function onUpdate(dc) {
        var x = dc.getWidth() / 2;
        var h = dc.getHeight();
        var mid = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        if (_app.end == null) {
            dc.drawText(x, h / 2, Graphics.FONT_SMALL, WatchUi.loadResource(Rez.Strings.waiting), mid);
            return;
        }
        var left = _app.end - Time.now().value();
        if (left <= 0) {
            dc.drawText(x, h / 2, Graphics.FONT_LARGE, WatchUi.loadResource(Rez.Strings.over), mid);
        } else {
            dc.drawText(x, h * 0.24, Graphics.FONT_SMALL, WatchUi.loadResource(Rez.Strings.left), mid);
            dc.drawText(x, h / 2, Graphics.FONT_NUMBER_THAI_HOT, (left / 60) + ":" + (left % 60).format("%02d"), mid);
        }
        dc.drawText(x, h * 0.80, Graphics.FONT_XTINY, Lang.format(WatchUi.loadResource(Rez.Strings.late), [_app.late]), mid);
    }
}
