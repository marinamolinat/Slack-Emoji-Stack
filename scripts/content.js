let selectionn = null;

// once popUp.js requests the emojis, this method responds witht the
// raw selected text that the user has highlighted 
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
     if (message.type === "GetSelectedEmojis") {

        const selection = window.getSelection(); // gets the text that the user has highlited. returns a Selection object 

        const fragment = selection.getRangeAt(0).cloneContents(); // returns a DocumentFragment object




        // This is done for emojis selected from the user input side 

        let imgList = fragment.querySelectorAll('img.emoji'); 
        const emojis= {};


        for (const img of imgList) {
          const name = img.getAttribute('data-stringify-text');

          // okay so the format of the backgroundImage is url("https://..."), so I slice off the first 5 characters ( url(") ) and the last 2 characters (") to get just the URL
          // Regex could also be used, but this may work for now ... 
          const url = img.style.backgroundImage.slice(5, -2);

          emojis[name] = url;   
          
      
                           
        } 


        // This is done for emojis selected from the messages sent by others!


        // This is done for emojis selected from the user input side 

        imgList = fragment.querySelectorAll('img[data-stringify-type="emoji"]'); 


        for (const img of imgList) {
          const name = img.getAttribute('alt');

          // okay so the format of the backgroundImage is url("https://..."), so I slice off the first 5 characters ( url(") ) and the last 2 characters (") to get just the URL
          // Regex could also be used, but this may work for now ... 
          const url = img.getAttribute('src');

          emojis[name] = url;   
          
      
                           
        } 






  

        
        selectionn = selection; // store the selection object in a global variable

        console.log("emojis", emojis);
        console.log(selection); 
       sendResponse(emojis);
     }



       // to insert emoji in a text field
      if (message.type === "InsertEmoji") {
       const el = document.activeElement;  

       // if selected element is a text field, insert emoji
       if (el && (el.isContentEditable || el.tagName === "TEXTAREA" || el.tagName === "INPUT")) {
           document.execCommand("insertText", false, message.text);
       }
      }

});


// ---------- ":" quick picker (in-page emoji panel) ----------

const picker = document.createElement("div");
picker.id = "esPicker";
picker.innerHTML = `
    <div id="esStacks"></div>
    <div id="esEmojis"></div>
    <div id="esEmpty" style="display: none;">
        <img src="${chrome.runtime.getURL("frontEnd/images/cat1.jpg")}" alt="!" id="esEmptyImage">
        <h2>No stacks yet !</h2>
        <ol>
            <li>Highlight some emojis in Slack</li>
            <li>Open the extension popup</li>
            <li>Press New stack</li>
        </ol>
    </div>
`;

const pickerStyle = document.createElement("style");
pickerStyle.textContent = `
    #esPicker {
        position: fixed;
        z-index: 9999;
        display: flex;
        width: 340px;
        height: 280px;
        border-radius: 16px;
        overflow: hidden;
        background-color:rgb(74, 21, 75);
        box-shadow: 0 8px 30px rgba(0, 0, 0, 0.45);
        font-family: "Lato", "Helvetica Neue", Helvetica, sans-serif;
    }

    #esStacks {
        width: 110px;
        flex-shrink: 0;
        overflow-y: auto;
        padding: 8px;
        display: flex;
        flex-direction: column;
        gap: 4px;
        background-color: rgba(0, 0, 0, 0.25);
    }

    .es-stack {
        display: flex;
        align-items: center;
        gap: 7px;
        border: none;
        border-radius: 8px;
        padding: 6px;
        background: none;
        color: white;
        font-size: 12px;
        font-weight: 700;
        text-align: left;
        cursor: pointer;
    }

    .es-stack img {
        width: 18px;
        height: 18px;
        flex-shrink: 0;
    }

    .es-stack span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .es-stack.active,
    .es-stack:hover {
        background-color: rgba(255, 255, 255, 0.15);
    }

    #esEmojis {
        flex: 1;
        overflow-y: auto;
        padding: 10px;
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 8px;
        align-content: start;
    }

    .es-emoji {
        aspect-ratio: 1;
        border: none;
        border-radius: 10px;
        padding: 6px;
        background-color: rgba(255, 255, 255, 0.15);
        cursor: pointer;
    }

    .es-emoji:hover {
        background-color: #E01E5A;
    }

    .es-emoji img {
        width: 100%;
        height: 100%;
        object-fit: contain;
    }

    #esEmpty {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 10px;
        padding: 12px;
        color: white;
    }

    #esEmpty img {
        width: 80px;
        height: 80px;
        border-radius: 10px;
    }

    #esEmpty h2 {
        margin: 0;
        font-size: 16px;
        font-weight: 900;
    }

    #esEmpty ol {
        margin: 0;
        padding-left: 22px;
        font-size: 12px;
        line-height: 1.8;
    }
`;
document.head.appendChild(pickerStyle);

let pickerOpen = false;
let pickerStacks = {};     // cached stacks from storage
let activeStack = null;
let pickerFirstInsert = false; // whether the typed ":" still needs to be replaced

// is the element a text field we can insert into?
function isTextField(el) {
    return el && (el.isContentEditable || el.tagName === "TEXTAREA" || el.tagName === "INPUT");
}

function openPicker(editor) {
    const rect = editor.getBoundingClientRect();
    picker.style.left = Math.max(8, rect.left) + "px";
    picker.style.top = Math.max(8, rect.top - 290) + "px"; // panel sits above the input
    document.body.appendChild(picker);
    pickerOpen = true;
    pickerFirstInsert = true;

    chrome.storage.local.get("stacks", (data) => {
        pickerStacks = data.stacks || {};
        activeStack = Object.keys(pickerStacks)[0] || null;
        renderPicker();
    });
}

function closePicker() {
    picker.remove();
    pickerOpen = false;
}

function renderPicker() {
    const stacksEl = picker.querySelector("#esStacks");
    const emojisEl = picker.querySelector("#esEmojis");
    const emptyEl = picker.querySelector("#esEmpty");

    // show the empty state when there are no stacks
    if (Object.keys(pickerStacks).length === 0) {
        stacksEl.style.display = "none";
        emojisEl.style.display = "none";
        emptyEl.style.display = "";
        return;
    }

    stacksEl.style.display = "";
    emojisEl.style.display = "";
    emptyEl.style.display = "none";

    // sidebar: one button per stack
    stacksEl.innerHTML = "";
    for (const name in pickerStacks) {
        const btn = document.createElement("button");
        btn.className = "es-stack" + (name === activeStack ? " active" : "");
        btn.dataset.name = name;

        const firstEmoji = pickerStacks[name][Object.keys(pickerStacks[name])[0]];
        const img = document.createElement("img");
        img.src = firstEmoji;

        const span = document.createElement("span");
        span.textContent = name;

        btn.append(img, span);
        stacksEl.appendChild(btn);
    }

    // emoji grid for the active stack
    emojisEl.innerHTML = "";
    for (const [name, url] of Object.entries(pickerStacks[activeStack] || {})) {
        const btn = document.createElement("button");
        btn.className = "es-emoji";
        btn.dataset.name = name;
        btn.title = name;

        const img = document.createElement("img");
        img.src = url;
        img.alt = name;

        btn.appendChild(img);
        emojisEl.appendChild(btn);
    }
}

// replaces the ":" the user typed with the real emoji code.
// stays open so the user can spam click emojis; only the first pick
// needs to swallow the ":" that opened the picker.
function insertPicked(name) {
    const code = name.startsWith(":") ? name : ":" + name + ":";

    if (pickerFirstInsert) {
        const sel = window.getSelection();
        if (sel && sel.modify) {
            sel.modify("extend", "backward", "character"); // select the ":"
        }
        pickerFirstInsert = false;
    }
    document.execCommand("insertText", false, code);
}

// keep the caret in the editor while clicking inside the picker
picker.addEventListener("mousedown", (e) => e.preventDefault());

picker.addEventListener("click", (e) => {
    const stackBtn = e.target.closest(".es-stack");
    if (stackBtn) {
        activeStack = stackBtn.dataset.name;
        renderPicker();
        return;
    }
    const emojiBtn = e.target.closest(".es-emoji");
    if (emojiBtn) {
        insertPicked(emojiBtn.dataset.name);
    }
});

document.addEventListener("mousedown", (e) => {
    if (pickerOpen && !picker.contains(e.target)) closePicker();
});

document.addEventListener("keydown", (e) => {
    if (!pickerOpen) {
        if (e.key === ":" && isTextField(e.target)) openPicker(e.target);
        return;
    }

    // picker is open: any real keypress closes it and lets Slack's own
    // autocomplete take over (it only shows once there's text after ":")
    if (e.key !== "Shift" && e.key !== "Control" && e.key !== "Alt" && e.key !== "Meta") {
        closePicker();
    }
});
