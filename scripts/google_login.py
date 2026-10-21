"""Google にログインして、Jarvis がカレンダーと Gmail を使えるようにする（初回だけ）。"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from jarvis.tools import google_services  # noqa: E402

if __name__ == "__main__":
    try:
        google_services.login()
    except google_services.GoogleNotConnected as e:
        print(e)
        sys.exit(1)
    print("Google との連携が完了しました。Jarvis を起動し直してください。")
