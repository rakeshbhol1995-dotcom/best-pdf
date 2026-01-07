const handleMergePDF = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('pdf', file);

    try {
        const response = await axios.post(`${API_BASE_URL}/upload`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });

        const newAdditionalPages = response.data.pages;
        setPages(prev => {
            const combined = [...prev, ...newAdditionalPages];
            updatePages(combined);
            return combined;
        });
        alert("PDF Merged Successfully!");

    } catch (err) {
        console.error("Merge Error", err);
        alert("Failed to merge PDF");
    }
};
