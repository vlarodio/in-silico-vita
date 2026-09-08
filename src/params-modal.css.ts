export const PARAMS_MODAL_STYLE_ID = "params-modal-style";

export const PARAMS_MODAL_CSS = `
  dialog.pm-root {
    width: min(680px, 92vw);
    max-height: 86vh;
    overflow: auto;
    background: #1f1f1f;
    color: #ccc;
    font-family: monospace;
    font-size: 13px;
    border: 1px solid #444;
    border-radius: 6px;
    padding: 0;
    line-height: 1.4;
  }
  dialog.pm-root::backdrop { background: rgba(0, 0, 0, 0.55); }
  dialog.pm-root .pm-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 14px;
    border-bottom: 1px solid #333;
    font-weight: bold;
  }
  dialog.pm-root .pm-close {
    background: none;
    border: none;
    color: #ccc;
    font-size: 18px;
    line-height: 1;
    cursor: pointer;
  }
  dialog.pm-root .pm-groups {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(270px, 1fr));
    gap: 2px 20px;
    padding: 12px 14px 8px;
  }
  dialog.pm-root .pm-group-title {
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #8ab;
    margin: 6px 0 4px;
    border-bottom: 1px dashed #333;
    padding-bottom: 2px;
  }
  dialog.pm-root .pm-field {
    display: grid;
    grid-template-columns: 1fr 92px 92px;
    gap: 8px;
    align-items: center;
    margin: 3px 0;
  }
  dialog.pm-root .pm-name {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  dialog.pm-root .pm-field input {
    width: 100%;
    box-sizing: border-box;
    padding: 2px 4px;
    background: #2a2a2a;
    color: #ccc;
    border: 1px solid #555;
    border-radius: 2px;
    font-family: inherit;
    font-size: inherit;
  }
  dialog.pm-root .pm-default {
    color: #888;
    font-size: 11px;
    text-align: right;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  dialog.pm-root .pm-foot {
    display: flex;
    justify-content: flex-end;
    padding: 10px 14px;
    border-top: 1px solid #333;
    position: sticky;
    bottom: 0;
    background: #1f1f1f;
  }
`;
