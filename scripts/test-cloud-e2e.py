#!/usr/bin/env python3
"""
E2E Cloud Validation Script

Validates the complete cloud integration flow:
1. Check cloud configuration
2. Upload a test file to Supabase Storage
3. Verify the file is accessible
4. Download and verify content
5. Clean up test file

Usage:
    python scripts/test-cloud-e2e.py
    python scripts/test-cloud-e2e.py --bucket fab-library --keep

Environment:
    SUPABASE_URL - Supabase project URL
    SUPABASE_SERVICE_KEY - Service role key
    BFF_URL - BFF API URL (optional)
"""

import argparse
import asyncio
import hashlib
import os
import sys
import tempfile
from pathlib import Path

# Add kernel to path
sys.path.insert(0, str(Path(__file__).parent.parent / "kernel" / "src"))


async def main():
    parser = argparse.ArgumentParser(description="E2E Cloud Validation")
    parser.add_argument(
        "--bucket",
        default="fab-library",
        choices=["fab-assets", "fab-library", "run-outputs", "moodboards", "models"],
        help="Target bucket for test upload",
    )
    parser.add_argument(
        "--file",
        type=Path,
        help="Custom file to upload (default: creates test file)",
    )
    parser.add_argument(
        "--keep",
        action="store_true",
        help="Keep uploaded test file (don't delete)",
    )
    parser.add_argument(
        "--verbose", "-v",
        action="store_true",
        help="Verbose output",
    )
    args = parser.parse_args()

    print("=" * 60)
    print("Cyntra Cloud E2E Validation")
    print("=" * 60)

    # Step 1: Check configuration
    print("\n[1/6] Checking cloud configuration...")

    from cyntra.cloud import CloudConfig, load_cloud_config

    config = load_cloud_config()

    if not config.is_configured:
        print("  ERROR: Cloud not configured!")
        print("  Set SUPABASE_URL and SUPABASE_SERVICE_KEY environment variables")
        sys.exit(1)

    print(f"  Supabase URL: {config.supabase_url}")
    print(f"  BFF URL: {config.bff_url}")
    print(f"  Storage configured: {config.storage_configured}")
    print(f"  BFF configured: {config.bff_configured}")

    # Step 2: Create CloudManager
    print("\n[2/6] Initializing CloudManager...")

    from cyntra.cloud import CloudManager

    cloud = CloudManager(config)

    if not cloud.has_storage:
        print("  ERROR: Storage client not initialized!")
        sys.exit(1)

    # Check health
    health = await cloud.check_health()
    print(f"  Cloud enabled: {health['enabled']}")
    print(f"  Storage configured: {health['storage']['configured']}")

    # Step 3: Prepare test file
    print("\n[3/6] Preparing test file...")

    if args.file:
        test_file = args.file
        if not test_file.exists():
            print(f"  ERROR: File not found: {test_file}")
            sys.exit(1)
        test_content = test_file.read_bytes()
    else:
        # Create a small test GLB-like file
        test_content = b"glTF" + os.urandom(1024)  # Fake GLB header + random data
        test_file = Path(tempfile.mktemp(suffix=".glb"))
        test_file.write_bytes(test_content)
        print(f"  Created test file: {test_file}")

    content_hash = hashlib.sha256(test_content).hexdigest()[:16]
    print(f"  File size: {len(test_content)} bytes")
    print(f"  Content hash: {content_hash}")

    # Step 4: Upload to Supabase Storage
    print(f"\n[4/6] Uploading to {args.bucket}...")

    test_path = f"e2e-test/{content_hash}_{test_file.name}"

    try:
        url = await cloud._storage.upload(args.bucket, test_path, test_file)
        print(f"  Uploaded successfully!")
        print(f"  URL: {url}")
    except Exception as e:
        print(f"  ERROR: Upload failed: {e}")
        sys.exit(1)

    # Step 5: Verify file exists
    print("\n[5/6] Verifying file accessibility...")

    try:
        exists = await cloud._storage.exists(args.bucket, test_path)
        if exists:
            print(f"  File exists in bucket: YES")
        else:
            print(f"  ERROR: File not found in bucket!")
            sys.exit(1)
    except Exception as e:
        print(f"  ERROR: Existence check failed: {e}")
        sys.exit(1)

    # Download and verify content
    print("\n[6/6] Downloading and verifying content...")

    download_path = Path(tempfile.mktemp(suffix=test_file.suffix))
    try:
        downloaded = await cloud._storage.download(args.bucket, test_path, download_path)
        downloaded_content = downloaded.read_bytes()
        downloaded_hash = hashlib.sha256(downloaded_content).hexdigest()[:16]

        if downloaded_hash == content_hash:
            print(f"  Content verification: PASSED")
            print(f"  Downloaded: {len(downloaded_content)} bytes")
        else:
            print(f"  ERROR: Content mismatch!")
            print(f"  Expected: {content_hash}")
            print(f"  Got: {downloaded_hash}")
            sys.exit(1)
    except Exception as e:
        print(f"  ERROR: Download failed: {e}")
        sys.exit(1)
    finally:
        download_path.unlink(missing_ok=True)

    # Cleanup
    if not args.keep:
        print("\n[Cleanup] Deleting test file...")
        try:
            await cloud._storage.delete(args.bucket, test_path)
            print(f"  Deleted: {test_path}")
        except Exception as e:
            print(f"  Warning: Cleanup failed: {e}")
    else:
        print(f"\n[Cleanup] Skipped (--keep flag)")
        print(f"  Test file remains at: {args.bucket}/{test_path}")

    # Cleanup temp file
    if not args.file and test_file.exists():
        test_file.unlink()

    await cloud.close()

    print("\n" + "=" * 60)
    print("E2E VALIDATION PASSED")
    print("=" * 60)
    print("\nCloud integration is working correctly!")


if __name__ == "__main__":
    asyncio.run(main())
