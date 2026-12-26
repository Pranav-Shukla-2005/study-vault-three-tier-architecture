"""Study Vault object storage helpers.

Production storage is Amazon S3. The application never exposes the bucket
publicly; downloads use short-lived presigned URLs.
"""

import os
from typing import BinaryIO

import boto3
from botocore.exceptions import BotoCoreError, ClientError

AWS_REGION = os.getenv("AWS_REGION", "ap-south-1")
S3_BUCKET = os.getenv("S3_BUCKET_NAME", "").strip()
S3_URL_EXPIRES = int(os.getenv("S3_URL_EXPIRES", "900"))

if not S3_BUCKET:
    raise RuntimeError("S3_BUCKET_NAME must be set when using S3 storage")

s3 = boto3.client("s3", region_name=AWS_REGION)


def upload_file(file_obj: BinaryIO, object_key: str) -> None:
    """Upload a PDF stream to the private S3 bucket."""
    try:
        s3.upload_fileobj(
            file_obj,
            S3_BUCKET,
            object_key,
            ExtraArgs={
                "ContentType": "application/pdf",
                "ServerSideEncryption": "AES256",
            },
        )
    except (BotoCoreError, ClientError):
        raise


def generate_download_url(object_key: str, filename: str | None = None) -> str:
    """Return a short-lived presigned URL for an S3 object."""
    params = {
        "Bucket": S3_BUCKET,
        "Key": object_key,
        "ResponseContentType": "application/pdf",
    }
    if filename:
        safe_filename = filename.replace('"', "'").replace("\r", "").replace("\n", "")
        params["ResponseContentDisposition"] = f'inline; filename="{safe_filename}.pdf"'

    return s3.generate_presigned_url(
        "get_object",
        Params=params,
        ExpiresIn=S3_URL_EXPIRES,
    )


def delete_file(object_key: str) -> None:
    """Delete an object from S3."""
    s3.delete_object(Bucket=S3_BUCKET, Key=object_key)


def object_exists(object_key: str) -> bool:
    """Check whether an S3 object exists."""
    try:
        s3.head_object(Bucket=S3_BUCKET, Key=object_key)
        return True
    except ClientError as exc:
        if exc.response.get("Error", {}).get("Code") in {"404", "NoSuchKey", "NotFound"}:
            return False
        raise
