
### Reporting Manager Field
- **Database**: Added  (optional string) to  table via prisma migration.
- **Backend**: Updated  and  to accept . Updated controller to handle the field.
- **Frontend**:
    - Added "Reporting Manager (Optional)" input field to PO Create and Edit pages.
    - Updated  and  state management to include this field.
    - Verified build passes for both api and web.

### Frontend-Backend Sync & IRN Integration
- **API Error Handling**: enhanced  to parse and display detailed TaxPro errors (e.g.,  array).
- **Invoice UI**:
    - Activated "Submit IRN" and "Cancel IRN" buttons in .
    - Implemented cancellation reason prompt and confirmation logic.
    - Added success toasts and data refresh to show generated IRN/QR codes immediately.
- **Verification**: Verified clean builds for both  and  after these integration changes.

### Final Build & Cleanup
- **Cleanup**: Removed , , and .
- **Final Verification**:
    - **Backend**:  passed successfully.
    - **Frontend**:  passed successfully.
- **Ready for Deployment**: The project is clean and fully built.
