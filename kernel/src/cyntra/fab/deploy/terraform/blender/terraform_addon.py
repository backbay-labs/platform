"""
Terraform Blender Add-on.

Provides UI panel for terrain editing and ops recording.

Installation:
    1. Edit > Preferences > Add-ons > Install
    2. Select this file
    3. Enable "Terraform Terrain Tools"
"""

bl_info = {
    "name": "Terraform Terrain Tools",
    "author": "Cyntra",
    "version": (1, 0, 0),
    "blender": (4, 0, 0),
    "location": "View3D > Sidebar > Terraform",
    "description": "Cross-tool deterministic terrain pipeline",
    "category": "3D View",
}

import bpy
from bpy.props import (
    StringProperty,
    FloatProperty,
    BoolProperty,
    EnumProperty,
    IntProperty,
)
from bpy.types import (
    Panel,
    Operator,
    PropertyGroup,
)
from pathlib import Path


class TerraformSettings(PropertyGroup):
    """Terraform settings stored in scene."""

    world_path: StringProperty(
        name="World Path",
        description="Path to terraform world directory",
        default="",
        subtype='DIR_PATH',
    )

    active_brush: StringProperty(
        name="Active Brush",
        description="Currently selected brush ID",
        default="",
    )

    brush_pressure: FloatProperty(
        name="Pressure",
        description="Brush pressure multiplier",
        default=1.0,
        min=0.0,
        max=2.0,
    )

    brush_size_mult: FloatProperty(
        name="Size Multiplier",
        description="Brush size multiplier",
        default=1.0,
        min=0.1,
        max=5.0,
    )

    recording: BoolProperty(
        name="Recording",
        description="Whether brush strokes are being recorded",
        default=False,
    )

    show_brush_preview: BoolProperty(
        name="Show Preview",
        description="Show brush preview on terrain",
        default=True,
    )


class TERRAFORM_OT_load_world(Operator):
    """Load a terraform world"""
    bl_idname = "terraform.load_world"
    bl_label = "Load World"
    bl_options = {'REGISTER', 'UNDO'}

    def execute(self, context):
        settings = context.scene.terraform_settings
        world_path = bpy.path.abspath(settings.world_path)

        if not world_path:
            self.report({'ERROR'}, "No world path specified")
            return {'CANCELLED'}

        try:
            import sys
            # Add kernel to path if not present
            kernel_path = str(Path(world_path).parent.parent.parent / "kernel" / "src")
            if kernel_path not in sys.path:
                sys.path.insert(0, kernel_path)

            from cyntra.terraform.blender_adapter import TerraformBlenderAdapter, init

            adapter = init(world_path)
            adapter.import_heightmap()

            # Store adapter reference
            context.scene["_terraform_adapter"] = adapter

            self.report({'INFO'}, f"Loaded world: {adapter.session.world_id}")
            return {'FINISHED'}

        except Exception as e:
            self.report({'ERROR'}, f"Failed to load world: {e}")
            return {'CANCELLED'}


class TERRAFORM_OT_load_brush(Operator):
    """Load a brushpack"""
    bl_idname = "terraform.load_brush"
    bl_label = "Load Brush"
    bl_options = {'REGISTER'}

    brush_path: StringProperty(
        name="Brush Path",
        default="",
        subtype='DIR_PATH',
    )

    def execute(self, context):
        adapter = context.scene.get("_terraform_adapter")
        if adapter is None:
            self.report({'ERROR'}, "No world loaded")
            return {'CANCELLED'}

        brush_path = bpy.path.abspath(self.brush_path)
        try:
            brush_id = adapter.load_brushpack(brush_path)
            context.scene.terraform_settings.active_brush = brush_id
            self.report({'INFO'}, f"Loaded brush: {brush_id}")
            return {'FINISHED'}
        except Exception as e:
            self.report({'ERROR'}, f"Failed to load brush: {e}")
            return {'CANCELLED'}

    def invoke(self, context, event):
        context.window_manager.fileselect_add(self)
        return {'RUNNING_MODAL'}


class TERRAFORM_OT_start_recording(Operator):
    """Start recording brush strokes"""
    bl_idname = "terraform.start_recording"
    bl_label = "Start Recording"

    def execute(self, context):
        adapter = context.scene.get("_terraform_adapter")
        if adapter is None:
            self.report({'ERROR'}, "No world loaded")
            return {'CANCELLED'}

        adapter.start_recording()
        context.scene.terraform_settings.recording = True
        return {'FINISHED'}


class TERRAFORM_OT_stop_recording(Operator):
    """Stop recording brush strokes"""
    bl_idname = "terraform.stop_recording"
    bl_label = "Stop Recording"

    def execute(self, context):
        adapter = context.scene.get("_terraform_adapter")
        if adapter is None:
            return {'CANCELLED'}

        adapter.stop_recording()
        context.scene.terraform_settings.recording = False
        return {'FINISHED'}


class TERRAFORM_OT_save_ops(Operator):
    """Save recorded ops to file"""
    bl_idname = "terraform.save_ops"
    bl_label = "Save Ops"
    bl_options = {'REGISTER'}

    filepath: StringProperty(
        name="Output Path",
        default="terrain_ops.jsonl",
        subtype='FILE_PATH',
    )

    def execute(self, context):
        adapter = context.scene.get("_terraform_adapter")
        if adapter is None:
            self.report({'ERROR'}, "No world loaded")
            return {'CANCELLED'}

        try:
            output_path = adapter.save_ops(self.filepath)
            self.report({'INFO'}, f"Saved ops: {output_path}")
            return {'FINISHED'}
        except Exception as e:
            self.report({'ERROR'}, f"Failed to save ops: {e}")
            return {'CANCELLED'}

    def invoke(self, context, event):
        context.window_manager.fileselect_add(self)
        return {'RUNNING_MODAL'}


class TERRAFORM_OT_export_heightmap(Operator):
    """Export terrain as heightmap"""
    bl_idname = "terraform.export_heightmap"
    bl_label = "Export Heightmap"
    bl_options = {'REGISTER'}

    filepath: StringProperty(
        name="Output Path",
        default="heightmap.r16",
        subtype='FILE_PATH',
    )

    format: EnumProperty(
        name="Format",
        items=[
            ('r16', "R16 (Raw 16-bit)", "Raw 16-bit heightmap"),
            ('png', "PNG (16-bit)", "PNG 16-bit grayscale"),
        ],
        default='r16',
    )

    def execute(self, context):
        adapter = context.scene.get("_terraform_adapter")
        if adapter is None:
            self.report({'ERROR'}, "No world loaded")
            return {'CANCELLED'}

        try:
            output_path = adapter.export_heightmap(self.filepath, self.format)
            self.report({'INFO'}, f"Exported: {output_path}")
            return {'FINISHED'}
        except Exception as e:
            self.report({'ERROR'}, f"Failed to export: {e}")
            return {'CANCELLED'}

    def invoke(self, context, event):
        context.window_manager.fileselect_add(self)
        return {'RUNNING_MODAL'}


class TERRAFORM_OT_import_gis(Operator):
    """Import GIS data"""
    bl_idname = "terraform.import_gis"
    bl_label = "Import GIS"
    bl_options = {'REGISTER', 'UNDO'}

    filepath: StringProperty(
        name="GIS File",
        default="",
        subtype='FILE_PATH',
    )

    layer_type: EnumProperty(
        name="Layer Type",
        items=[
            ('roads', "Roads", "Import as road curves"),
            ('buildings', "Buildings", "Import as building footprints"),
        ],
        default='roads',
    )

    def execute(self, context):
        adapter = context.scene.get("_terraform_adapter")
        if adapter is None:
            self.report({'ERROR'}, "No world loaded")
            return {'CANCELLED'}

        try:
            count = adapter.import_gis(self.filepath, self.layer_type)
            self.report({'INFO'}, f"Imported {count} {self.layer_type}")
            return {'FINISHED'}
        except Exception as e:
            self.report({'ERROR'}, f"Failed to import: {e}")
            return {'CANCELLED'}

    def invoke(self, context, event):
        context.window_manager.fileselect_add(self)
        return {'RUNNING_MODAL'}


class TERRAFORM_PT_main_panel(Panel):
    """Main terraform panel"""
    bl_label = "Terraform"
    bl_idname = "TERRAFORM_PT_main"
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'Terraform'

    def draw(self, context):
        layout = self.layout
        settings = context.scene.terraform_settings

        # World section
        box = layout.box()
        box.label(text="World", icon='WORLD')
        box.prop(settings, "world_path", text="")
        box.operator("terraform.load_world", icon='IMPORT')

        # Check if world is loaded
        adapter = context.scene.get("_terraform_adapter")
        if adapter:
            box.label(text=f"Loaded: {adapter.session.world_id}", icon='CHECKMARK')


class TERRAFORM_PT_brush_panel(Panel):
    """Brush panel"""
    bl_label = "Brushes"
    bl_idname = "TERRAFORM_PT_brushes"
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'Terraform'
    bl_parent_id = "TERRAFORM_PT_main"

    def draw(self, context):
        layout = self.layout
        settings = context.scene.terraform_settings

        adapter = context.scene.get("_terraform_adapter")
        if adapter is None:
            layout.label(text="Load a world first")
            return

        layout.operator("terraform.load_brush", icon='BRUSH_DATA')

        if settings.active_brush:
            layout.label(text=f"Active: {settings.active_brush}")

        layout.prop(settings, "brush_pressure")
        layout.prop(settings, "brush_size_mult")
        layout.prop(settings, "show_brush_preview")


class TERRAFORM_PT_recording_panel(Panel):
    """Recording panel"""
    bl_label = "Recording"
    bl_idname = "TERRAFORM_PT_recording"
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'Terraform'
    bl_parent_id = "TERRAFORM_PT_main"

    def draw(self, context):
        layout = self.layout
        settings = context.scene.terraform_settings

        adapter = context.scene.get("_terraform_adapter")
        if adapter is None:
            layout.label(text="Load a world first")
            return

        row = layout.row()
        if settings.recording:
            row.operator("terraform.stop_recording", icon='PAUSE', text="Stop")
            row.label(text="RECORDING", icon='REC')
        else:
            row.operator("terraform.start_recording", icon='REC', text="Record")

        # Show stroke count
        stroke_count = len(adapter.session.strokes)
        layout.label(text=f"Strokes: {stroke_count}")

        layout.operator("terraform.save_ops", icon='FILE_TICK')


class TERRAFORM_PT_export_panel(Panel):
    """Export panel"""
    bl_label = "Export"
    bl_idname = "TERRAFORM_PT_export"
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'Terraform'
    bl_parent_id = "TERRAFORM_PT_main"

    def draw(self, context):
        layout = self.layout

        adapter = context.scene.get("_terraform_adapter")
        if adapter is None:
            layout.label(text="Load a world first")
            return

        layout.operator("terraform.export_heightmap", icon='IMAGE_DATA')
        layout.operator("terraform.import_gis", icon='IMPORT')


# Registration
classes = [
    TerraformSettings,
    TERRAFORM_OT_load_world,
    TERRAFORM_OT_load_brush,
    TERRAFORM_OT_start_recording,
    TERRAFORM_OT_stop_recording,
    TERRAFORM_OT_save_ops,
    TERRAFORM_OT_export_heightmap,
    TERRAFORM_OT_import_gis,
    TERRAFORM_PT_main_panel,
    TERRAFORM_PT_brush_panel,
    TERRAFORM_PT_recording_panel,
    TERRAFORM_PT_export_panel,
]


def register():
    for cls in classes:
        bpy.utils.register_class(cls)

    bpy.types.Scene.terraform_settings = bpy.props.PointerProperty(type=TerraformSettings)


def unregister():
    for cls in reversed(classes):
        bpy.utils.unregister_class(cls)

    del bpy.types.Scene.terraform_settings


if __name__ == "__main__":
    register()
