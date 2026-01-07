import sys
import os
import json

# Try importing libraries
try:
    import fitz  # PyMuPDF
    FITZ_AVAILABLE = True
except ImportError:
    FITZ_AVAILABLE = False

def convert_pdf_to_html(file_path):
    """
    Convert PDF to HTML while preserving the original file.
    This function only READS the PDF, never modifies it.
    """
    if not os.path.exists(file_path):
        return json.dumps({"error": "File not found"})

    try:
        if FITZ_AVAILABLE:
            # Open PDF in READ-ONLY mode
            doc = fitz.open(file_path)
            html_content = ""
            
            # Better HTML structure with page preservation
            html_content += '<div style="font-family: Arial, sans-serif; max-width: 21cm; margin: 0 auto;">'
            
            for page_num, page in enumerate(doc):
                # Get page dimensions
                rect = page.rect
                
                # Add page container with proper dimensions
                html_content += f'<div class="pdf-page" style="width: {rect.width}px; min-height: {rect.height}px; margin-bottom: 20px; page-break-after: always;">'
                
                # Extract text with formatting (READ-ONLY operation)
                page_html = page.get_text("html")
                html_content += page_html
                
                html_content += '</div>'
            
            # Close document properly
            doc.close()
            
            html_content += '</div>'
            
            return json.dumps({"success": True, "html": html_content})
        
        # Fallback simulation
        else:
            return json.dumps({
                "success": True, 
                "html": """
                <div style='padding:40px; font-family: Arial, sans-serif;'>
                    <h1>Mock Conversion</h1>
                    <p><strong>Note:</strong> PyMuPDF (fitz) not found on server.</p>
                    <p>This is simulated content for demonstration.</p>
                    <p>To get real PDF conversion, install PyMuPDF:</p>
                    <pre>pip install pymupdf</pre>
                </div>
                """
            })

    except Exception as e:
        return json.dumps({"error": str(e)})

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"error": "No file path provided"}))
        sys.exit(1)

    file_path = sys.argv[1]
    
    # Ensure stdout encoding is utf-8
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
        
    result = convert_pdf_to_html(file_path)
    print(result)
