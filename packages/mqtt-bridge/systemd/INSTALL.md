# Systemd Installation Guide

This guide covers installing and running ya-modbus-bridge as a systemd service on Linux systems.

## Prerequisites

- Linux system with systemd v235 or higher (v247+ recommended for full security features)
- Node.js 22.12+ or 24. On Node.js 26.4 and newer, serial (RTU) requests time out ([#507](https://github.com/groupsky/ya-modbus/issues/507)).
- Root or sudo access
- ya-modbus-bridge installed globally via npm

**Note:** This service file uses security hardening features that require systemd v247+ for full functionality. On older systems (v235-v246), the service will still work but some security directives will be ignored. Systems older than v235 are not supported.

## Installation Steps

### 1. Install ya-modbus-bridge globally

```bash
sudo npm install -g @ya-modbus/mqtt-bridge
```

### 2. Create system user

Create a dedicated, unprivileged system user for running the service:

```bash
sudo useradd --system --shell /usr/sbin/nologin ya-modbus-bridge
```

**Note:** The home/state directory `/var/lib/ya-modbus-bridge` is automatically created by systemd with correct ownership when the service starts (via `StateDirectory=ya-modbus-bridge`). Do not create it manually. The bridge keeps the USB adapters selected at run time there, in `bridge-state.json`.

### 3. Grant serial port access (if using serial Modbus)

If you're using serial Modbus connections (RS-485/RS-232 via USB adapters like `/dev/ttyUSB0`), add the service user to the `dialout` group:

```bash
sudo usermod -a -G dialout ya-modbus-bridge
```

On Arch Linux, serial ports belong to the `uucp` group instead of `dialout`.

The service can only open serial devices from the drivers listed in `DeviceAllow=` in the unit file (`ttyS`, `ttyUSB`, `ttyACM`, `ttyAMA`, `ttySC`). For another driver, add a `DeviceAllow=char-<name> rw` line with the name from `/proc/devices`.

A USB adapter can get a new `ttyUSB` number when it is plugged in again. In the device configuration, use a stable path from `/dev/serial/by-id/` or `/dev/serial/by-path/` instead. See [Unplugging a Serial Adapter](../README.md#unplugging-a-serial-adapter).

**Note:** Skip this step if you're only using Modbus TCP.

### 4. Create configuration directory

```bash
sudo mkdir -p /etc/ya-modbus-bridge
```

### 5. Locate systemd configuration files

After global installation, find the systemd configuration files:

```bash
# Find the npm global installation directory
# Use npm root -g which works reliably across different npm configurations
NPM_GLOBAL_ROOT=$(npm root -g 2>/dev/null || echo "/usr/local/lib/node_modules")
SYSTEMD_FILES="$NPM_GLOBAL_ROOT/@ya-modbus/mqtt-bridge/systemd"

# If the above fails (e.g., using nvm), try finding via the binary location
if [ ! -d "$SYSTEMD_FILES" ]; then
  BRIDGE_BIN=$(which ya-modbus-bridge 2>/dev/null)
  if [ -n "$BRIDGE_BIN" ]; then
    # Follow symlink to actual package location
    BRIDGE_BIN=$(readlink -f "$BRIDGE_BIN")
    SYSTEMD_FILES="$(dirname "$(dirname "$(dirname "$(dirname "$BRIDGE_BIN")")")")/systemd"
    echo "Found via binary location: $SYSTEMD_FILES"
  fi
fi

# Verify the path exists and exit if not found
if [ ! -d "$SYSTEMD_FILES" ]; then
  echo "ERROR: Could not locate systemd configuration files."
  echo "Expected location: $SYSTEMD_FILES"
  echo "Please download files manually from the GitHub repository (see below)."
  exit 1
fi

echo "Found systemd files at: $SYSTEMD_FILES"
ls -la "$SYSTEMD_FILES"
```

If the automatic detection fails, download the files directly from the GitHub repository:
https://github.com/groupsky/ya-modbus/tree/main/packages/mqtt-bridge/systemd

### 6. Create configuration file

Copy the example configuration and customize it:

```bash
sudo cp "$SYSTEMD_FILES/config.json.example" /etc/ya-modbus-bridge/config.json
sudo nano /etc/ya-modbus-bridge/config.json
```

Edit the configuration to match your MQTT broker settings. For sensitive credentials, ensure proper file permissions:

```bash
sudo chmod 600 /etc/ya-modbus-bridge/config.json
sudo chown ya-modbus-bridge:ya-modbus-bridge /etc/ya-modbus-bridge/config.json
```

Check the file as the service user, who owns it. The command prints each error with its path and exits with 1 if there is one. It opens no serial port and no MQTT connection:

```bash
sudo -u ya-modbus-bridge ya-modbus-bridge check --config /etc/ya-modbus-bridge/config.json
```

The service file runs the same check as `ExecStartPre`, so a bad config stops the service before it connects to MQTT:

```ini
ExecStartPre=/usr/bin/ya-modbus-bridge check --config /etc/ya-modbus-bridge/config.json
ExecStart=/usr/bin/ya-modbus-bridge run --config /etc/ya-modbus-bridge/config.json
```

The errors of a failed check are in `journalctl -u ya-modbus-bridge`.

### 7. Create environment file

```bash
sudo cp "$SYSTEMD_FILES/environment.example" /etc/ya-modbus-bridge/environment
sudo nano /etc/ya-modbus-bridge/environment
```

Set appropriate permissions:

```bash
sudo chmod 600 /etc/ya-modbus-bridge/environment
sudo chown ya-modbus-bridge:ya-modbus-bridge /etc/ya-modbus-bridge/environment
```

### 8. Set configuration directory ownership

```bash
sudo chown -R ya-modbus-bridge:ya-modbus-bridge /etc/ya-modbus-bridge
```

Note: The state directory ownership is handled automatically by systemd's `StateDirectory` directive.

### 9. Install systemd service file

Copy the service file to systemd:

```bash
sudo cp "$SYSTEMD_FILES/ya-modbus-bridge.service" /etc/systemd/system/
```

**Important:** The service file expects `ya-modbus-bridge` to be available at `/usr/bin/ya-modbus-bridge`. Verify the binary location:

```bash
which ya-modbus-bridge
```

**Note:** The service sets `ProtectHome=yes` and `NoExecPaths=/`, and `ExecPaths` allows only `/usr/bin`, `/usr/local/bin`, `/usr/lib`, `/usr/local/lib`, `/lib` and `/lib64`. Node.js and the global package must be installed in these paths. A user-level install such as nvm under `/home` will fail to start.

If the binary is not in `/usr/bin` (for example it is in `/usr/local/bin`), you have two options:

**Option A:** Create a symlink (recommended):

```bash
sudo ln -s $(which ya-modbus-bridge) /usr/bin/ya-modbus-bridge
```

**Option B:** Edit the service file to use the actual path:

```bash
# Find the actual path
BRIDGE_PATH=$(which ya-modbus-bridge)

# Edit the service file
sudo sed -i "s|/usr/bin/ya-modbus-bridge|$BRIDGE_PATH|g" /etc/systemd/system/ya-modbus-bridge.service
```

### 10. Reload systemd and enable service

```bash
# Reload systemd configuration
sudo systemctl daemon-reload

# Enable service to start on boot
sudo systemctl enable ya-modbus-bridge.service

# Start the service
sudo systemctl start ya-modbus-bridge.service
```

## Verification

### Check service status

```bash
sudo systemctl status ya-modbus-bridge.service
```

You should see output indicating the service is "active (running)".

### View logs

```bash
# View recent logs
sudo journalctl -u ya-modbus-bridge.service -n 50

# Follow logs in real-time
sudo journalctl -u ya-modbus-bridge.service -f

# View logs from today
sudo journalctl -u ya-modbus-bridge.service --since today
```

## Management Commands

### Start the service

```bash
sudo systemctl start ya-modbus-bridge.service
```

### Stop the service

```bash
sudo systemctl stop ya-modbus-bridge.service
```

### Restart the service

```bash
sudo systemctl restart ya-modbus-bridge.service
```

### Enable auto-start on boot

```bash
sudo systemctl enable ya-modbus-bridge.service
```

### Disable auto-start

```bash
sudo systemctl disable ya-modbus-bridge.service
```

### Check if service is enabled

```bash
systemctl is-enabled ya-modbus-bridge.service
```

### Check if service is running

```bash
systemctl is-active ya-modbus-bridge.service
```

## Updates

When updating the ya-modbus-bridge package:

```bash
# Backup current configuration (recommended)
sudo cp -r /etc/ya-modbus-bridge /etc/ya-modbus-bridge.backup.$(date +%Y%m%d)

# Stop the service
sudo systemctl stop ya-modbus-bridge.service

# Update the package
sudo npm update -g @ya-modbus/mqtt-bridge

# Start the service
sudo systemctl start ya-modbus-bridge.service

# Verify
sudo systemctl status ya-modbus-bridge.service

# Remove backup after confirming update works (optional)
# sudo rm -rf /etc/ya-modbus-bridge.backup.*
```

## Security Analysis

To analyze the security posture of your service:

```bash
systemd-analyze security ya-modbus-bridge.service
```

This command provides a security score (0-10, lower is better) and identifies potential improvements.

## Troubleshooting

### Service won't start

1. Check service status for errors:

   ```bash
   sudo systemctl status ya-modbus-bridge.service
   ```

2. View detailed logs:

   ```bash
   sudo journalctl -u ya-modbus-bridge.service -n 100
   ```

3. Verify configuration file syntax:

   ```bash
   # Using jq (install with: sudo apt install jq)
   cat /etc/ya-modbus-bridge/config.json | jq .

   # Alternative using Node.js (no extra dependencies)
   node -e "console.log(JSON.stringify(require('/etc/ya-modbus-bridge/config.json'), null, 2))"
   ```

4. Check file permissions:

   ```bash
   ls -la /etc/ya-modbus-bridge/
   ls -la /var/lib/ya-modbus-bridge/
   ```

5. Verify ya-modbus-bridge is installed:
   ```bash
   which ya-modbus-bridge
   ya-modbus-bridge --version
   ```

### Permission errors

Ensure configuration files are owned by the service user:

```bash
sudo chown -R ya-modbus-bridge:ya-modbus-bridge /etc/ya-modbus-bridge
```

Note: The state directory `/var/lib/ya-modbus-bridge` is automatically managed by systemd's `StateDirectory` directive with correct ownership.

If the serial port fails with `EPERM` or `Operation not permitted`, the serial driver was not loaded when the service started (for example, the adapter was plugged in later). Restart the service:

```bash
sudo systemctl restart ya-modbus-bridge
```

### MQTT connection issues

1. Verify MQTT broker is accessible:

   ```bash
   telnet your-mqtt-broker 1883
   ```

2. Check network configuration in the service file allows MQTT traffic

3. Review MQTT credentials in configuration file

### Service crashes frequently

1. Check logs for error messages:

   ```bash
   sudo journalctl -u ya-modbus-bridge.service -p err
   ```

2. Consider increasing memory limits in the service file if you see OOM errors

3. Adjust `RestartSec` in the service file to prevent rapid restart loops

## Advanced Configuration

### Custom environment variables for local overrides

Create `/etc/ya-modbus-bridge/environment.local` for local overrides that won't be tracked in version control:

```bash
sudo nano /etc/ya-modbus-bridge/environment.local
```

This file is loaded after `environment` (note the `-` prefix in the service file makes it optional).

### Adjusting resource limits

Edit `/etc/systemd/system/ya-modbus-bridge.service` and modify:

- `MemoryMax`: Maximum memory usage
- `CPUQuota`: CPU usage percentage
- `TasksMax`: Maximum number of tasks/threads

After editing, reload systemd:

```bash
sudo systemctl daemon-reload
sudo systemctl restart ya-modbus-bridge.service
```

### Multiple instances

To run multiple bridge instances:

1. Copy the service file with a different name:

   ```bash
   sudo cp /etc/systemd/system/ya-modbus-bridge.service /etc/systemd/system/ya-modbus-bridge-instance2.service
   ```

2. Edit the new service file to use a different configuration path:

   ```bash
   sudo sed -i 's|/etc/ya-modbus-bridge/|/etc/ya-modbus-bridge-instance2/|g' /etc/systemd/system/ya-modbus-bridge-instance2.service
   sudo sed -i 's|StateDirectory=ya-modbus-bridge|StateDirectory=ya-modbus-bridge-instance2|g' /etc/systemd/system/ya-modbus-bridge-instance2.service
   ```

3. Create separate configuration directory and files for the new instance:

   ```bash
   sudo mkdir -p /etc/ya-modbus-bridge-instance2
   sudo cp /etc/ya-modbus-bridge/config.json /etc/ya-modbus-bridge-instance2/
   sudo cp /etc/ya-modbus-bridge/environment /etc/ya-modbus-bridge-instance2/
   sudo chown -R ya-modbus-bridge:ya-modbus-bridge /etc/ya-modbus-bridge-instance2
   # Edit the config for the new instance
   sudo nano /etc/ya-modbus-bridge-instance2/config.json
   ```

4. Reload, enable, and start:

   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable ya-modbus-bridge-instance2.service
   sudo systemctl start ya-modbus-bridge-instance2.service
   ```

## Uninstallation

To completely remove the service:

```bash
# Stop and disable service
sudo systemctl stop ya-modbus-bridge.service
sudo systemctl disable ya-modbus-bridge.service

# Remove service file
sudo rm /etc/systemd/system/ya-modbus-bridge.service

# Remove symlink if created during installation (step 9, Option A)
sudo rm -f /usr/bin/ya-modbus-bridge

# Reload systemd
sudo systemctl daemon-reload

# Remove configuration and data (CAUTION: this deletes all data)
sudo rm -rf /etc/ya-modbus-bridge
sudo rm -rf /var/lib/ya-modbus-bridge

# Remove system user
sudo userdel ya-modbus-bridge

# Optionally uninstall the package
sudo npm uninstall -g @ya-modbus/mqtt-bridge
```

## Additional Resources

- [systemd service documentation](https://www.freedesktop.org/software/systemd/man/systemd.service.html)
- [systemd security features](https://www.freedesktop.org/software/systemd/man/systemd.exec.html#Sandboxing)
- [journalctl documentation](https://www.freedesktop.org/software/systemd/man/journalctl.html)
