#!/usr/bin/env python3
"""
Kept for the habit: the German pages and every other language are now
written together by scripts/build-pages.py, which this simply runs.
"""
import os
import runpy

runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "build-pages.py"), run_name="__main__")
