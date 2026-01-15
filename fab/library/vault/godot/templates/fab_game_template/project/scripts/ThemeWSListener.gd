## ThemeWSListener - WebSocket client for real-time theme updates
##
## Connects to the Cyntra theme preview server and forwards theme updates
## to the ThemeUniformBus. Handles reconnection automatically.
##
## Usage:
##   Add as autoload after ThemeUniformBus in project.godot:
##   [autoload]
##   ThemeUniformBus="*res://scripts/ThemeUniformBus.gd"
##   ThemeWSListener="*res://scripts/ThemeWSListener.gd"
##
##   Or instantiate in a scene:
##   var listener = ThemeWSListener.new()
##   listener.server_url = "ws://localhost:9876/theme"
##   add_child(listener)
extends Node

## WebSocket server URL
@export var server_url: String = "ws://localhost:9876/theme"

## Auto-reconnect on disconnect
@export var auto_reconnect: bool = true

## Reconnection delay in seconds
@export var reconnect_delay: float = 3.0

## Enable debug logging
@export var debug_mode: bool = false

## WebSocket peer
var _socket: WebSocketPeer = WebSocketPeer.new()

## Connection state
var _connected: bool = false

## Reconnection timer
var _reconnect_timer: float = 0.0

## Reference to ThemeUniformBus
var _theme_bus: Node = null


func _ready() -> void:
	# Get reference to ThemeUniformBus
	_theme_bus = get_node_or_null("/root/ThemeUniformBus")
	if _theme_bus == null:
		push_warning("[ThemeWSListener] ThemeUniformBus not found as autoload")

	# Start connection
	_connect_to_server()


func _process(delta: float) -> void:
	_socket.poll()

	var state = _socket.get_ready_state()

	match state:
		WebSocketPeer.STATE_OPEN:
			if not _connected:
				_connected = true
				_on_connected()

			# Process incoming messages
			while _socket.get_available_packet_count() > 0:
				var packet = _socket.get_packet()
				_handle_message(packet.get_string_from_utf8())

		WebSocketPeer.STATE_CLOSED:
			if _connected:
				_connected = false
				_on_disconnected()

			# Handle reconnection
			if auto_reconnect:
				_reconnect_timer += delta
				if _reconnect_timer >= reconnect_delay:
					_reconnect_timer = 0.0
					_connect_to_server()

		WebSocketPeer.STATE_CLOSING:
			pass  # Waiting for close to complete

		WebSocketPeer.STATE_CONNECTING:
			pass  # Waiting for connection


func _connect_to_server() -> void:
	if debug_mode:
		print("[ThemeWSListener] Connecting to: ", server_url)

	var err = _socket.connect_to_url(server_url)
	if err != OK:
		push_warning("[ThemeWSListener] Connection failed with error: ", err)


func _on_connected() -> void:
	print("[ThemeWSListener] Connected to theme server")

	if _theme_bus:
		_theme_bus.connection_status_changed.emit(true)

	# Request current theme
	_send_message({
		"type": "get_theme",
		"id": null  # Request current active theme
	})


func _on_disconnected() -> void:
	print("[ThemeWSListener] Disconnected from theme server")

	if _theme_bus:
		_theme_bus.connection_status_changed.emit(false)


func _handle_message(json_str: String) -> void:
	if debug_mode:
		print("[ThemeWSListener] Received: ", json_str.left(200))

	var parsed = JSON.parse_string(json_str)
	if parsed == null:
		push_warning("[ThemeWSListener] Failed to parse JSON: ", json_str.left(100))
		return

	if not parsed is Dictionary:
		return

	var msg_type = parsed.get("type", "")

	match msg_type:
		"theme_update":
			_handle_theme_update(parsed)

		"theme_list":
			_handle_theme_list(parsed)

		"error":
			push_warning("[ThemeWSListener] Server error: ", parsed.get("message", "unknown"))

		_:
			if debug_mode:
				print("[ThemeWSListener] Unknown message type: ", msg_type)


func _handle_theme_update(data: Dictionary) -> void:
	var theme_data = data.get("theme", {})

	if theme_data.is_empty():
		push_warning("[ThemeWSListener] Empty theme data received")
		return

	if _theme_bus:
		_theme_bus.apply_theme(theme_data)
	else:
		push_warning("[ThemeWSListener] ThemeUniformBus not available")


func _handle_theme_list(data: Dictionary) -> void:
	var themes = data.get("themes", [])
	if debug_mode:
		print("[ThemeWSListener] Available themes: ", themes)


func _send_message(data: Dictionary) -> void:
	if _socket.get_ready_state() != WebSocketPeer.STATE_OPEN:
		return

	var json_str = JSON.stringify(data)
	_socket.send_text(json_str)


## Request a specific theme from the server
func request_theme(theme_id: String) -> void:
	_send_message({
		"type": "get_theme",
		"id": theme_id
	})


## Select a theme (notifies server and applies locally)
func select_theme(theme_id: String) -> void:
	_send_message({
		"type": "select_theme",
		"id": theme_id
	})


## Send a theme patch (partial update)
func patch_theme(patch: Dictionary) -> void:
	_send_message({
		"type": "patch_theme",
		"patch": patch
	})


## Disconnect from server
func disconnect_from_server() -> void:
	auto_reconnect = false
	_socket.close()


## Reconnect to server
func reconnect() -> void:
	auto_reconnect = true
	_connect_to_server()


## Check if connected
func is_connected() -> bool:
	return _connected


## Get connection state as string
func get_connection_state() -> String:
	match _socket.get_ready_state():
		WebSocketPeer.STATE_CONNECTING:
			return "connecting"
		WebSocketPeer.STATE_OPEN:
			return "connected"
		WebSocketPeer.STATE_CLOSING:
			return "closing"
		WebSocketPeer.STATE_CLOSED:
			return "disconnected"
	return "unknown"
