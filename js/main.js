// Draw the full waveform of the audio
function drawWaveform(data, canvas, currentTime, totalTime, promptTime = 3) {
  const ctx = canvas.getContext("2d");
  // console.log((new Date()).getTime());

  const step = Math.ceil(data.length / canvas.width);
  const amp = canvas.height / 2;
  const currentRatio = currentTime / totalTime;
  const promptRatio = promptTime / totalTime;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "transparent"; // Background color
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const barWidth = 2; //4;      // Width of each bar
  const gap = 1; // Space between bars

  let maxVal = 0;
  let sumArray = [];
  for (let i = 0; i < canvas.width; i += barWidth + gap) {
    let sum = 0;
    for (let j = 0; j < step; j++) {
      // const datum = data[(i * step / (barWidth + gap)) + j];
      const datum = Math.abs(data[i * step + j]);
      sum += datum;
    }
    sumArray.push(sum);
    maxVal = Math.max(sum, maxVal);
  }

  for (let i = 0; i < canvas.width; i += barWidth + gap) {
    let mean = sumArray[Math.round(i / (barWidth + gap))] / maxVal;
    mean = Math.pow(mean, 0.8);
    mean = Math.max(mean, 0.05);
    // console.log(maxVal, mean);
    if (i < currentRatio * canvas.width) {
      if (i < promptRatio * canvas.width) {
        ctx.fillStyle = "#8FBDDF"; //"#F06A8A";
      } else {
        ctx.fillStyle = "#9FDE83"; //"#8FBDDF";
      }
    } else {
      ctx.fillStyle = "#858585";
    }
    ctx.beginPath();
    // ctx.fillRect(i, (1 + min) * amp, barWidth, (max - min) * amp);
    ctx.roundRect(i, (1 - mean) * amp, barWidth, 2 * mean * amp, [100]);
    // ctx.stroke();
    ctx.fill();
  }
}

function audioVisualizer(audio, canvas, promptTime = 3) {
  let audioData = null;

  // Set up AudioContext and Analyzer
  const audioContext = new (window.AudioContext || window.webkitAudioContext)();
  const analyser = audioContext.createAnalyser();
  const source = audioContext.createMediaElementSource(audio);
  source.connect(analyser);
  analyser.connect(audioContext.destination);

  // Fetch and decode the audio file data
  fetch(audio.src)
    .then((response) => response.arrayBuffer())
    .then((data) => audioContext.decodeAudioData(data))
    .then((buffer) => {
      audioData = buffer.getChannelData(0);
      drawWaveform(audioData, canvas, 0, audio.duration, promptTime);
    });

  audio.addEventListener("play", function () {
    if (audioContext.state === "suspended") {
      audioContext.resume();
    }
  });

  let userInteracted = false;
  audio.addEventListener("seeking", function () {
    if (audioContext.state === "suspended") {
      audioContext.resume();
    }
    userInteracted = true;
  });

  // Update waveform display during audio playback
  setInterval(function () {
    if (audio.paused != true || userInteracted) {
      drawWaveform(
        audioData,
        canvas,
        audio.currentTime,
        audio.duration,
        promptTime,
      );
      userInteracted = false;
    }
  }, 50);
}

function divBuilderSeedTTSEval(id, data) {
  const fragment = document.createDocumentFragment();

  for (let i = 0; i < data["text_list"].length; i++) {
    const copiedNode = document.importNode(
      document.querySelector("#prompt-template").content,
      true
    );

    const promptText = copiedNode.querySelector(".ditto-prompt-text > span");
    promptText.innerText = data["prompt_text_list"][i];
    const text = copiedNode.querySelector(".ditto-text > span");
    text.innerText = data["text_list"][i];
    
    const toggleElement = copiedNode.querySelector(".ditto-toggle");
    if (toggleElement) {
      toggleElement.remove();
    }
    const sampleBox = copiedNode.querySelector(".ditto-sample-box");
    if (sampleBox) {
      sampleBox.classList.add("show"); 
      

      const promptAudioSection = document.createElement('div');
      promptAudioSection.className = 'prompt-audio-player-section';
      promptAudioSection.style.paddingBottom = '15px';

      const promptHeaderElement = document.createElement('th'); 
      promptHeaderElement.textContent = 'Prompt Audio:';
      promptAudioSection.appendChild(promptHeaderElement);

      const promptAudioPlayer = document.createElement('audio');
      promptAudioPlayer.controls = true;
      promptAudioPlayer.preload = 'none';
      promptAudioPlayer.style.width = '25%'; // Make it responsive

      let promptAudioSrc = '';
      promptAudioSrc = data.prompt_path + "/" + data["wav_list"][i][0] + "/prompt/" + data["wav_list"][i][1];

      promptAudioPlayer.src = promptAudioSrc;
      promptAudioSection.appendChild(promptAudioPlayer);

      // Insert the new prompt audio section inside .ditto-sample-box,
      // but *before* the div that contains the tables.
      const tableContainerDiv = sampleBox.querySelector('.table-responsive.pt-3'); //
      sampleBox.insertBefore(promptAudioSection, tableContainerDiv);
    }

    
    const table1 = copiedNode.querySelector(".dynamically-generated-table-1");
    const thead1 = table1.querySelector('thead');
    const tbody1 = table1.querySelector('tbody');


    if (thead1) thead1.innerHTML = '';
    if (tbody1) tbody1.innerHTML = '';


    const headers1 = ["MI-DFM (GibbsTTS) + Numerical KO", "MI-DFM w/o corrector + Numerical KO", "MI-DFM + Grid-searched"]; 
    const headerRow1 = thead1.insertRow();
    headers1.forEach(headerText => {
      const th = document.createElement('th');
      th.textContent = headerText;

      if (headerText === "MI-DFM (GibbsTTS) + Numerical KO") th.className = "border-right"; 
      headerRow1.appendChild(th);
    });
    

    const dataRow1 = tbody1.insertRow();
    const numCols1 = headers1.length; 
    for (let j = 0; j < numCols1; j++) {
      if (j < data["path_sort_list"].length) { 
        const cell = dataRow1.insertCell();
        const audio = document.createElement('audio');
        audio.controls = true;
        audio.preload = "none";
        audio.src = data["audio_base_dir"] + "/" + data["wav_list"][i][0] + "/" + data["path_sort_list"][j] + "/" + data["wav_list"][i][1];
        cell.appendChild(audio);

        if (j === 0) cell.className = "border-right";
        cell.setAttribute('data-label', headers1[j]); 
      }
    }

     
    const table2 = copiedNode.querySelector(".dynamically-generated-table-2");
    const thead2 = table2.querySelector('thead');
    const tbody2 = table2.querySelector('tbody');

    if (thead2) thead2.innerHTML = '';
    if (tbody2) tbody2.innerHTML = '';

    const headers2 = ["Mask DFM + Closed-form KO", "Mask DFM + DiFlow-TTS", "Mask Diffusion + MaskGCT ", "MaskGCT (original) + MaskGCT"];
    const headerRow2 = thead2.insertRow();
    headers2.forEach(headerText => {
      const th = document.createElement('th');
      th.textContent = headerText;
      headerRow2.appendChild(th);
    });

    const dataRow2 = tbody2.insertRow();
    const startIndexTable2 = numCols1;  
    for (let k = 0; k < headers2.length; k++) {
      const dataIndex = startIndexTable2 + k;  
      if (dataIndex < data["path_sort_list"].length) {
        const cell = dataRow2.insertCell();
        const audio = document.createElement('audio');
        audio.controls = true;
        audio.preload = "none";
        audio.src = data["audio_base_dir"] + "/" + data["wav_list"][i][0] + "/" + data["path_sort_list"][dataIndex] + "/" + data["wav_list"][i][1];
        cell.appendChild(audio);
        cell.setAttribute('data-label', headers2[k]);
      } else if (dataIndex < data["path_sort_list"].length) {
        const cell = dataRow2.insertCell();
        // cell.textContent = "N/A";
        cell.setAttribute('data-label', headers2[k]);
      }
    }

    fragment.appendChild(copiedNode);
  }

  const root = document.querySelector(id);
  root.appendChild(fragment);  
}

function divBuilderCv3Eval(id, data) {
  const fragment = document.createDocumentFragment();

  for (let i = 0; i < data["text_list"].length; i++) {
    const copiedNode = document.importNode(
      document.querySelector("#prompt-template").content,
      true
    );

    const promptText = copiedNode.querySelector(".ditto-prompt-text > span");
    promptText.innerText = data["prompt_text_list"][i];
    const text = copiedNode.querySelector(".ditto-text > span");
    text.innerText = data["text_list"][i];
    
    const toggleElement = copiedNode.querySelector(".ditto-toggle");
    if (toggleElement) {
      toggleElement.remove();
    }
    const sampleBox = copiedNode.querySelector(".ditto-sample-box");
    if (sampleBox) {
      sampleBox.classList.add("show"); 
      

      const promptAudioSection = document.createElement('div');
      promptAudioSection.className = 'prompt-audio-player-section';
      promptAudioSection.style.paddingBottom = '15px';

      const promptHeaderElement = document.createElement('th'); 
      promptHeaderElement.textContent = 'Prompt Audio:';
      promptAudioSection.appendChild(promptHeaderElement);

      const promptAudioPlayer = document.createElement('audio');
      promptAudioPlayer.controls = true;
      promptAudioPlayer.preload = 'none';
      promptAudioPlayer.style.width = '25%'; // Make it responsive

      let promptAudioSrc = '';
      promptAudioSrc = data.prompt_path + "/" + data["wav_list"][i][0] + "/prompt/" + data["wav_list"][i][1];

      promptAudioPlayer.src = promptAudioSrc;
      promptAudioSection.appendChild(promptAudioPlayer);

      // Insert the new prompt audio section inside .ditto-sample-box,
      // but *before* the div that contains the tables.
      const tableContainerDiv = sampleBox.querySelector('.table-responsive.pt-3'); //
      sampleBox.insertBefore(promptAudioSection, tableContainerDiv);
    }

    
    const table1 = copiedNode.querySelector(".dynamically-generated-table-1");
    const thead1 = table1.querySelector('thead');
    const tbody1 = table1.querySelector('tbody');


    if (thead1) thead1.innerHTML = '';
    if (tbody1) tbody1.innerHTML = '';


    const headers1 = ["MI-DFM (GibbsTTS) + Numerical KO", "MI-DFM w/o corrector + Numerical KO", "MI-DFM + Searched"]; 
    const headerRow1 = thead1.insertRow();
    headers1.forEach(headerText => {
      const th = document.createElement('th');
      th.textContent = headerText;

      if (headerText === "MI-DFM (GibbsTTS) + Numerical KO") th.className = "border-right"; 
      headerRow1.appendChild(th);
    });
    

    const dataRow1 = tbody1.insertRow();
    const numCols1 = headers1.length; 
    for (let j = 0; j < numCols1; j++) {
      if (j < data["path_sort_list"].length) { 
        const cell = dataRow1.insertCell();
        const audio = document.createElement('audio');
        audio.controls = true;
        audio.preload = "none";
        audio.src = data["audio_base_dir"] + "/" + data["wav_list"][i][0] + "/" + data["path_sort_list"][j] + "/" + data["wav_list"][i][1];
        cell.appendChild(audio);

        if (j === 0) cell.className = "border-right";
        cell.setAttribute('data-label', headers1[j]); 
      }
    }

     
    const table2 = copiedNode.querySelector(".dynamically-generated-table-2");
    const thead2 = table2.querySelector('thead');
    const tbody2 = table2.querySelector('tbody');

    if (thead2) thead2.innerHTML = '';
    if (tbody2) tbody2.innerHTML = '';

    const headers2 = ["Mask DFM + Closed-form KO", "Mask DFM + DiFlow-TTS", "Mask Diffusion + MaskGCT ", "MaskGCT (original) + MaskGCT"];
    const headerRow2 = thead2.insertRow();
    headers2.forEach(headerText => {
      const th = document.createElement('th');
      th.textContent = headerText;
      headerRow2.appendChild(th);
    });

    const dataRow2 = tbody2.insertRow();
    const startIndexTable2 = numCols1;  
    for (let k = 0; k < headers2.length; k++) {
      const dataIndex = startIndexTable2 + k;  
      if (dataIndex < data["path_sort_list"].length) {
        const cell = dataRow2.insertCell();
        const audio = document.createElement('audio');
        audio.controls = true;
        audio.preload = "none";
        audio.src = data["audio_base_dir"] + "/" + data["wav_list"][i][0] + "/" + data["path_sort_list"][dataIndex] + "/" + data["wav_list"][i][1];
        cell.appendChild(audio);
        cell.setAttribute('data-label', headers2[k]);
      } else if (dataIndex < data["path_sort_list"].length) {
        const cell = dataRow2.insertCell();
        // cell.textContent = "N/A";
        cell.setAttribute('data-label', headers2[k]);
      }
    }

    fragment.appendChild(copiedNode);
  }

  const root = document.querySelector(id);
  root.appendChild(fragment);  
}

const SeedTTSEvalData = {

  prompt_text_list: [
    "Television can make you dumb, but it can also be good education.",
    "Henry's return to the throne lasted less than six months.",
    "This man looked exactly the same, except that now the roles were reversed.",
    "The Knights conquered the Prussians and converted them to Christianity.",
    "中国外交部新闻发言人，华春莹一月十六日也称。",
    "汤姆自言自语道，这世界原来并不是那么空洞乏味啊。",
    "有时候胎儿有鼻子无法呼吸，有嘴巴不能吃喝。",
    "该委员会的角色，类似新总统的亲友团或后援团。",
  ],

  prompt_path: "audios",

  text_list:[
    "We don't have the budget to produce it in studio quality.",
    "They are often in dual or quadruple mounts, allowing a high rate of fire.",
    "He also tried to remember some good stories to relate as he sheared the sheep.",
    "His wife Ginny survives him with their son, two grandchildren and a great grandchild.",
    "收银员用收银机撤销结账两月，偷拿超市九点二万元。",
    "全部以工本费办证费会员费个人所得税，等费用为名目来收取。",
    "夏日清爽补养喝燕窝，产前打造优质母体，产后补养元气好气色。",
    "上发条的弹簧钟发明之前，没有准点时间来确保远程航行的安全。",
  ],

  audio_base_dir: "audios",
  path_sort_list: [
    "beta",
    "beta-CTMC",
    "midfm",
    "optimal",
    "diflow",
    "maskgct-D2",
    "maskgct",
  ],

  wav_list: [
    ["en","common_voice_en_13900-common_voice_en_13901.wav"],
    ["en","common_voice_en_25346256-common_voice_en_25346259.wav"],
    ["en","common_voice_en_188092-common_voice_en_188093.wav"],
    ["en","common_voice_en_19397397-common_voice_en_19397399.wav"],
    ["zh","00005316-00000069.wav"],
    ["zh","00005481-00000044.wav"],
    ["zh","00005285-00000012.wav"],
    ["zh","00005476-00000047.wav"]
  ],

  prompt_time: Array(4).fill(4),
};

const Cv3EvalData = {
  prompt_text_list:[
    "By hook or by crook.",
    "The Cook Islands are an island country in free association with New Zealand, located in Polynesia, in the middle of the South Pacific Ocean.",
    "The judge told Blake it was \"almost inevitable\" he was going to be sent to jail.",
    "The use of the Internet and the World Wide Web allows learners to have access to information at all times.",
    '该庙历代为当地彭姓家族所主持。',
    "加入这样的组织，通常只需要填写一张在线表格；尽管有些组织提供或要求额外的验证。",
    "奥古斯都皇帝开始招募医生，甚至组建了第一支罗马医疗队，用于战后医疗。",
    "这些网站得到了很多关注，尤其是在教育领域。"
  ],

  prompt_path: "audios",

  text_list: [
    "The remix by Lee Ranaldo, \"Lee's Trees\" was released as a single.",
    "Nevertheless, all French-speaking Belgians and Swiss would have learned standard French in school, so they would be able to understand you even if you used the standard French numbering system.",
    "He recently lost against Raonic in the Brisbane Open.",
    "In inland regions of Northern India and Pakistan, yogurt is commonly used in curries; in Southern India and some other coastal regions of the subcontinent, coconut milk is commonly used.",
    "台湾铁路管理局车站等级为台湾铁路管理局的车站级别。",
     "实际上，澳大利亚市面上的大多数回旋镖都飞不回来。初学者最好不要尝试在大风中投掷回旋镖",
     "对于很容易适应新文化的旅行者来说，有时很难重新适应他们的本土文化。",
     "这种行为经常导致领导和团队其他成员之间产生分歧。"
  ],

  audio_base_dir: "audios",
  path_sort_list: [
    "beta",
    "beta-CTMC",
    "midfm",
    "optimal",
    "diflow",
    "maskgct-D2",
    "maskgct",
  ],

  wav_list: [
    ["en","uttid_4.wav"],
    ["en","uttid_481.wav"],
    ["en","uttid_414.wav"],
    ["en","uttid_483.wav"],
    ["zh","uttid_60.wav"],
    ["zh","uttid_481.wav"],
    ["zh","uttid_495.wav"],
    ["zh","uttid_414.wav"]
  ],

  prompt_time: Array(4).fill(4),
};



divBuilderSeedTTSEval("#seed-tts-eval", SeedTTSEvalData);
divBuilderCv3Eval("#cv3-eval", Cv3EvalData);


addEventListener("scroll", (event) => {
  if (document.querySelector("#myTab").offsetTop < window.scrollY) {
    document.querySelector("#fab").classList.add("show");
  } else {
    document.querySelector("#fab").classList.remove("show");
  }
});
