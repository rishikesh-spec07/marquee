package com.marquee.app;

import android.content.Context;
import android.os.Build;
import android.os.PowerManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ThermalGuard")
public class ThermalGuardPlugin extends Plugin {
    private PowerManager.OnThermalStatusChangedListener thermalListener;

    @Override
    public void load() {
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        if (pm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            thermalListener = status -> {
                JSObject ret = new JSObject();
                ret.put("thermalStatus", status);
                ret.put("isPowerSaveMode", pm.isPowerSaveMode());
                notifyListeners("thermalStatusChange", ret);
            };
            pm.addThermalStatusListener(thermalListener);
        }
    }

    @Override
    protected void handleOnDestroy() {
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        if (pm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && thermalListener != null) {
            pm.removeThermalStatusListener(thermalListener);
            thermalListener = null;
        }
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        JSObject ret = new JSObject();
        int status = 0;
        boolean powerSave = false;
        if (pm != null) {
            powerSave = pm.isPowerSaveMode();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                status = pm.getCurrentThermalStatus();
            }
        }
        ret.put("thermalStatus", status);
        ret.put("isPowerSaveMode", powerSave);
        call.resolve(ret);
    }
}
