

//prompts the  create modal 
document.getElementById("newStackButton").addEventListener("click", async function() {

    const emojis = await getSelectedEmojis();
    const count = emojis ? Object.keys(emojis).length : 0;
    document.getElementById("selectedCount").textContent =
        count + " emoji" + (count === 1 ? "" : "s") + " selected in Slack";

    document.getElementById("nameModal").showModal();

}); 


// fucntion to get the highlted / selected emojis using the content script
async function getSelectedEmojis() {

    // calls the Chrome API to get current active tab
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs.length) return null;

    try {
        // sends message to content script to request the selected emojis
        // fails if the tab isn't app.slack.com, since the content script only runs there
        return await chrome.tabs.sendMessage(tabs[0].id, { type: "GetSelectedEmojis" });
    } catch (e) {
        console.log(e.message);
        return null;
    }
}


//create new stacks
document.getElementById("createButton").addEventListener("click", async function(e) {
    e.preventDefault(); // stop the form's dialog submit from closing it before validation runs

    const name = document.getElementById("dialogNameInput").value.trim();

    // first check that the name value exists
    if (!name) {
        alert("Please enter a name for your stack.");
        return;
    }

    const data = await chrome.storage.local.get("stacks");
    const stacks = data.stacks || {}; // empty if there is no stack

    // check if the stack name already exists in storage
    if (stacks[name]) {
       alert("A stack with that name already exists !");
       return;
    }

    const emojis = await getSelectedEmojis();

    // check that its not empty
    if (emojis && Object.keys(emojis).length > 0) {

        stacks[name] = emojis;  // adds emojis to new stack

        await chrome.storage.local.set({ stacks: stacks });
        console.log("saved :)) ", stacks);
        document.getElementById("dialogNameInput").value = "";
        document.getElementById("nameModal").close();
        displayStacks();

    } else {
        alert("No emojis were selected. Please select some emojis in Slack before creating a stack.");
    }

});


// import a stack from the clipboard (the format "Export stack" copies)
document.getElementById("importButton").addEventListener("click", async function() {
    let text;
    try {
        text = await navigator.clipboard.readText();
    } catch (e) {
        alert("Couldn't read your clipboard. Copy an exported stack first.");
        return;
    }

    let data;
    try {
        data = JSON.parse(text);
    } catch (e) {
        alert("Your clipboard doesn't contain a valid exported stack.");
        return;
    }

    let name = document.getElementById("dialogNameInput").value.trim();
    let emojis = null;

    if (isEmojiMap(data)) {
        // bare {emojiName: url} map -- take the name from the input field
        emojis = data;
    } else if (data && typeof data === "object" && !Array.isArray(data)) {
        // exported shape {stackName: {emojiName: url}} -- use its name unless one was typed
        const keys = Object.keys(data);
        if (keys.length === 1 && isEmojiMap(data[keys[0]])) {
            if (!name) name = keys[0];
            emojis = data[keys[0]];
        }
    }

    if (!emojis) {
        alert("Your clipboard doesn't contain a valid exported stack.");
        return;
    }
    if (!name) {
        alert("Type a name for the imported stack first.");
        return;
    }

    const stored = await chrome.storage.local.get("stacks");
    const stacks = stored.stacks || {};

    if (stacks[name]) {
        alert("A stack with that name already exists !");
        return;
    }

    stacks[name] = emojis;
    await chrome.storage.local.set({ stacks });
    document.getElementById("dialogNameInput").value = "";
    document.getElementById("nameModal").close();
    displayStacks();
});

// is this a {emojiName: url} shaped object?
function isEmojiMap(obj) {
    return obj && typeof obj === "object" && !Array.isArray(obj) &&
        Object.keys(obj).length > 0 &&
        Object.values(obj).every(v => typeof v === "string");
}

// display stacks in the popup
displayStacks();
function displayStacks() {
       chrome.storage.local.get("stacks", function (data) {
           const stacks = data.stacks || {};
           const list = document.getElementById("stacksContainer");
           const emptyState = document.getElementById("emptyState");

           list.innerHTML = ""; // clears whats there

           const names = Object.keys(stacks);

           // show the empty state when there are no stacks
           if (names.length === 0) {
               list.style.display = "none";
               emptyState.style.display = "";
               return;
           }

           list.style.display = "";
           emptyState.style.display = "none";

           for (const name of names) {
               const emojis = stacks[name];
               const count = Object.keys(emojis).length;

               const div = document.createElement("div");
               div.className = "stackItem";

               const imgUrl = emojis[Object.keys(emojis)[0]]; // sets the background image to the first emoji in the stack
               div.style.backgroundImage = `linear-gradient(to top, #4A154B, transparent 55%), url(${imgUrl})`;

               const nameEl = document.createElement("div");
               nameEl.className = "stackName";
               nameEl.textContent = name;

               const countEl = document.createElement("div");
               countEl.className = "stackCount";
               countEl.textContent = count + " emoji" + (count === 1 ? "" : "s");

               div.append(nameEl, countEl);
               list.appendChild(div);
               div.addEventListener("click", () => showStackDetail(name, emojis)); // functionality for clicking
           }
       });
   }
 

// add fucntionality after clicking a stack
 function showStackDetail(name, emojis) {

       document.getElementById("homeView").style.display = "none";
       document.getElementById("stackDetail").style.display = "";
       document.getElementById("title").textContent = name;


        // back button functionality
     document.getElementById("backButton").addEventListener("click", () => location.reload());
 
       const container = document.getElementById("emojiContainer");
       container.innerHTML = "";



       //display each emoji in the stack
       for (const emojiName in emojis) {
           const div = document.createElement("div");
           div.className = "emojiItem";
           div.style.backgroundImage = `url(${emojis[emojiName]})`;
           div.title = emojiName; // hovering shows the name of emoji


           // functioanlity when emoji is clicked
           div.addEventListener("click", async () => {

            const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
            if (!tabs.length) return;

            try {
                // sends message to content script so it can insert the emojis
                await chrome.tabs.sendMessage(tabs[0].id, { type: "InsertEmoji", text: emojiName });
            } catch (e) {
                // tab isn't app.slack.com, so the content script isn't there
            }
       

            
            

           });

            //Funcionality to delete emoji from stack
             div.addEventListener("contextmenu", async (e) => {
                e.preventDefault(); // prevents the normal apperance of the context menu 
                const data = await chrome.storage.local.get("stacks");
                const stacks = data.stacks || {};
                delete stacks[name][emojiName];             
                await chrome.storage.local.set({ stacks });
                showStackDetail(name, stacks[name]);          // re renders the stack
            });
           container.appendChild(div);
       }


   
 
}


// delete a stack
document.getElementById("deleteButton").addEventListener("click", function()  {

    const dialog = document.getElementById("confirmDialog");
    const name = document.getElementById("title").textContent; // get name of stack

    dialog.showModal();
   


    dialog.addEventListener("close", async () => {
        if (dialog.returnValue === "yes") {


            const data = await chrome.storage.local.get("stacks");
            const stacks = data.stacks || {};
            delete stacks[name];
            await chrome.storage.local.set({ stacks });
              location.reload();

            
        } 

    }, { once: true });

      

});


// add emojis to a new stack
document.getElementById("addButton").addEventListener("click", async () => {
    const name = document.getElementById("title").textContent;
 
       const emojis = await getSelectedEmojis(); 

        if (!emojis || Object.keys(emojis).length === 0) {
           alert("No emojis selected in Slack!");
           return;
        }

        const data = await chrome.storage.local.get("stacks");
       const stacks = data.stacks || {};
 
       Object.assign(stacks[name], emojis);  // add emojis to stack
 
       await chrome.storage.local.set({ stacks });
       showStackDetail(name, stacks[name]);  // re renders when chrome.storage is done





});

// export a stack to the clipboard as json
document.getElementById("exportButton").addEventListener("click", async function() {
    const name = document.getElementById("title").textContent;

    const data = await chrome.storage.local.get("stacks");
    const stacks = data.stacks || {};
    const stack = stacks[name];
    if (!stack) return;

    try {
        await navigator.clipboard.writeText(JSON.stringify({ [name]: stack }, null, 2));
        this.textContent = "Copied!";
        setTimeout(() => { this.textContent = "Export stack"; }, 1500);
    } catch (e) {
        alert("Couldn't copy the stack to your clipboard.");
    }
});

// rename a stack
document.getElementById("editButton").addEventListener("click", function() {
    document.getElementById("renameInput").value = document.getElementById("title").textContent;
    document.getElementById("renameModal").showModal();
});

document.getElementById("renameButton").addEventListener("click", async function(e) {
    e.preventDefault(); // stop the form's dialog submit from closing it before validation runs

    const oldName = document.getElementById("title").textContent;
    const newName = document.getElementById("renameInput").value.trim();

    // only rename if the new name isnt empty
    if (!newName) {
        alert("Please enter a name for your stack.");
        return;
    }

    const data = await chrome.storage.local.get("stacks");
    const stacks = data.stacks || {};

    // and doesnt already exist
    if (stacks[newName]) {
        alert("A stack with that name already exists !");
        return;
    }

    stacks[newName] = stacks[oldName];
    delete stacks[oldName];
    await chrome.storage.local.set({ stacks });

    document.getElementById("renameModal").close();
    showStackDetail(newName, stacks[newName]);  // re renders with the new name
});
