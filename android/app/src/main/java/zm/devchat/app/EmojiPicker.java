package zm.devchat.app;

import android.app.Activity;
import android.app.Dialog;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.util.*;
import java.util.function.Consumer;

// Render the included color font natively, including on phones with older emoji.
final class EmojiPicker extends BaseAdapter {
    private final Activity activity;
    private final List<String[]> all=new ArrayList<>(), visible=new ArrayList<>();
    private final Typeface emoji;
    private final int cell;
    private static final String QUICK="😀🙂😂😍🤗👍❤️🔥✅🚀👀💡🤔🙏🙌🎉💻🐛⚡🛠💚😅🤣😊";

    static void open(Activity activity, Consumer<String> picked) {
        try { new EmojiPicker(activity).show(picked); }
        catch(IOException | RuntimeException e){Toast.makeText(activity,"Use your keyboard’s emoji key.",Toast.LENGTH_SHORT).show();}
    }
    private int dp(int n){return Math.round(n*activity.getResources().getDisplayMetrics().density);}
    private EmojiPicker(Activity activity) throws IOException {
        this.activity=activity;
        cell=dp(48);
        emoji=Typeface.createFromAsset(activity.getAssets(),"NotoColorEmoji.ttf");
        try(BufferedReader r=new BufferedReader(new InputStreamReader(activity.getAssets().open("emoji.tsv"),"UTF-8"))){
            String line;
            while((line=r.readLine())!=null)all.add(line.split("\t",2));
        }
        all.sort(Comparator.comparingInt(row->{
            int i=QUICK.indexOf(row[0].codePointAt(0));
            return i<0?Integer.MAX_VALUE:i;
        }));
        visible.addAll(all);
    }
    private void show(Consumer<String> picked){
        Dialog d=new Dialog(activity);
        d.requestWindowFeature(Window.FEATURE_NO_TITLE);
        Window w=d.getWindow();
        w.setGravity(Gravity.BOTTOM);
        w.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        LinearLayout panel=new LinearLayout(activity);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(dp(16),dp(12),dp(16),dp(16));
        GradientDrawable bg=new GradientDrawable();
        bg.setColor(0xff101e2c);bg.setCornerRadius(dp(22));
        w.setBackgroundDrawable(bg);
        LinearLayout header=new LinearLayout(activity);
        EditText search=new EditText(activity);
        search.setSingleLine();
        search.setHint("Search emoji");
        search.setHintTextColor(0xffaec1d2);
        search.setTextColor(0xfffafcff);
        search.setTextSize(16);
        header.addView(search,new LinearLayout.LayoutParams(0,cell,1));
        TextView close=new TextView(activity);
        close.setText("×");close.setTextSize(28);close.setTextColor(0xff83efd3);
        close.setGravity(Gravity.CENTER);close.setContentDescription("Close");
        close.setOnClickListener(v->d.dismiss());
        header.addView(close,cell,cell);
        panel.addView(header);
        GridView grid=new GridView(activity);
        grid.setNumColumns(GridView.AUTO_FIT);
        grid.setColumnWidth(cell);
        grid.setAdapter(this);
        grid.setOnItemClickListener((parent,v,i,id)->{picked.accept(getItem(i)[0]);d.dismiss();});
        panel.addView(grid,new LinearLayout.LayoutParams(-1,0,1));
        search.addTextChangedListener(new TextWatcher(){
            public void beforeTextChanged(CharSequence s,int a,int b,int c){}
            public void onTextChanged(CharSequence s,int a,int b,int c){}
            public void afterTextChanged(Editable value){
                String q=value.toString().trim().toLowerCase(Locale.ROOT);
                visible.clear();
                for(String[] entry:all)if(entry[1].contains(q)||entry[0].contains(q))visible.add(entry);
                notifyDataSetChanged();
                grid.setSelection(0);
            }
        });
        d.setContentView(panel);
        d.show();
        w.setLayout(-1,Math.min(dp(425),activity.getResources().getDisplayMetrics().heightPixels*3/4));
    }
    public int getCount(){return visible.size();}
    public String[] getItem(int p){return visible.get(p);}
    public long getItemId(int p){return p;}
    public View getView(int p,View recycled,ViewGroup parent){
        TextView label=(TextView)recycled;
        if(label==null){
            label=new TextView(activity);
            label.setLayoutParams(new AbsListView.LayoutParams(-1,cell));
            label.setGravity(Gravity.CENTER);
            label.setTypeface(emoji);
            label.setTextSize(26);
            label.setTextColor(0xffedfffb);
        }
        label.setText(getItem(p)[0]);
        label.setContentDescription(getItem(p)[1]);
        return label;
    }
}
