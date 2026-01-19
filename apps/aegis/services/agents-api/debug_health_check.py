#!/usr/bin/env python3
"""Debug the database health check to see exact error details."""

import asyncio
import sys
import traceback
from pathlib import Path

# Add src to path
sys.path.insert(0, str(Path(__file__).parent / "src"))

from backend.config import BackendSettings
from backend.services.adapters.pg.engine import create_async_db_engine


async def debug_health_check():
    """Run the same health check logic as the container to see exact errors."""
    print("🔧 Debugging database health check...")

    try:
        settings = BackendSettings()
        print(f"📋 Database URL: {settings.db_url[:60]}...")
        print(f"📋 Service: {settings.service_name}")
        print(f"📋 Environment: {settings.env}")

        # Step 1: Try to create the engine
        print("\n1️⃣ Creating async engine...")
        temp_engine = create_async_db_engine(settings)
        print("✅ Engine created successfully")

        # Step 2: Try to connect
        print("\n2️⃣ Testing connection...")
        async with temp_engine.connect() as conn:
            print("✅ Connection established")

            # Step 3: Try to execute simple query
            print("\n3️⃣ Executing SELECT 1...")
            await conn.exec_driver_sql("SELECT 1")
            print("✅ Query executed successfully")

        # Step 4: Clean up
        print("\n4️⃣ Disposing engine...")
        await temp_engine.dispose()
        print("✅ Engine disposed successfully")

        print("\n🎉 Health check should be working!")

    except Exception as e:
        print(f"\n❌ Error at step: {type(e).__name__}: {e}")
        print(f"\n📋 Full traceback:")
        traceback.print_exc()

        # Try to get more details about the connection
        try:
            print(f"\n🔍 Exception details:")
            print(f"   Type: {type(e)}")
            print(f"   Args: {e.args}")
            if hasattr(e, "__cause__") and e.__cause__:
                print(f"   Cause: {type(e.__cause__)}: {e.__cause__}")
        except:
            pass


if __name__ == "__main__":
    asyncio.run(debug_health_check())
