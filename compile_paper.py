import urllib.request
import io
import zipfile
import os
import pypdf

pkg_dir = r"c:\Users\rishi\Desktop\studymaterials\7th sem\PAGB\PAGP EL\PAGP-EL\ieee_paper_package"
zip_buf = io.BytesIO()
with zipfile.ZipFile(zip_buf, "w", zipfile.ZIP_DEFLATED) as zf:
    zf.write(os.path.join(pkg_dir, "paper.tex"), "paper.tex")
    zf.write(os.path.join(pkg_dir, "references.bib"), "references.bib")
    zf.write(os.path.join(pkg_dir, "figures", "system_architecture.jpg"), "figures/system_architecture.jpg")
    zf.write(os.path.join(pkg_dir, "figures", "metric4_accuracy_speedup.jpg"), "figures/metric4_accuracy_speedup.jpg")
    zf.write(os.path.join(pkg_dir, "figures", "amdahl_law_scaling.jpg"), "figures/amdahl_law_scaling.jpg")
    zf.write(os.path.join(pkg_dir, "figures", "simulation_fan_flow.jpg"), "figures/simulation_fan_flow.jpg")

zip_data = zip_buf.getvalue()
print("Compressed Zip size:", len(zip_data), "bytes")

boundary = "----WebKitFormBoundary7MA4YWxkTrZu0gW"
header = f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"paper.zip\"\r\nContent-Type: application/zip\r\n\r\n".encode("latin1")
footer = f"\r\n--{boundary}--\r\n".encode("latin1")
body = header + zip_data + footer

req = urllib.request.Request(
    "https://latexonline.cc/compile?target=paper.tex&command=pdflatex",
    data=body,
    headers={
        "Content-Type": f"multipart/form-data; boundary={boundary}",
        "User-Agent": "Mozilla/5.0"
    }
)

try:
    print("Submitting compressed package to compiler...")
    with urllib.request.urlopen(req, timeout=90) as resp:
        content = resp.read()
        print("Received response, len:", len(content))
        if content.startswith(b"%PDF"):
            pdf_path = os.path.join(pkg_dir, "AutoTune_FX_Paper.pdf")
            with open(pdf_path, "wb") as f:
                f.write(content)
            print("Successfully written PDF to:", pdf_path)
            pdf_r = pypdf.PdfReader(pdf_path)
            print("Total PDF Page Count:", len(pdf_r.pages))
        else:
            print("Server compilation log snippet:\n", content[:2500].decode("utf-8", errors="ignore"))
except Exception as e:
    print("Request failed:", e)
