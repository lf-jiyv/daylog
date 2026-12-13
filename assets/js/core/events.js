/* ==========================================================================
   core/events.js
   轻量发布/订阅。视图之间不直接互相调用，统一通过事件解耦。
   ========================================================================== */

(function (DayLog) {
  'use strict';

  function Bus() {
    this._listeners = Object.create(null);
  }

  Bus.prototype.on = function (name, handler) {
    if (typeof handler !== 'function') return function () {};
    var list = this._listeners[name] || (this._listeners[name] = []);
    list.push(handler);
    return this.off.bind(this, name, handler);
  };

  Bus.prototype.once = function (name, handler) {
    var self = this;
    function wrapper(payload) {
      self.off(name, wrapper);
      handler(payload);
    }
    return this.on(name, wrapper);
  };

  Bus.prototype.off = function (name, handler) {
    var list = this._listeners[name];
    if (!list) return;
    if (!handler) {
      delete this._listeners[name];
      return;
    }
    var index = list.indexOf(handler);
    if (index > -1) list.splice(index, 1);
    if (!list.length) delete this._listeners[name];
  };

  Bus.prototype.emit = function (name, payload) {
    var list = this._listeners[name];
    if (!list || !list.length) return;
    list.slice().forEach(function (handler) {
      try {
        handler(payload);
      } catch (error) {
        if (window.console && console.error) {
          console.error('[DayLog] listener failed:', name, error);
        }
      }
    });
  };

  DayLog.bus = new Bus();
})(window.DayLog = window.DayLog || {});
